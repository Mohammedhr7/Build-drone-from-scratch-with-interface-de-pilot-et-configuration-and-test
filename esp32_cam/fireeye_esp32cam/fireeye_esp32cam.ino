/*
 * ============================================================================
 * FIREYE V2 — ESP32-CAM Live Wi-Fi MJPEG Streaming Firmware
 * Target Board: AI-Thinker ESP32-CAM (OV2640) — also supports WROVER / ESP-EYE
 * Upload via: Arduino IDE
 *
 * Arduino IDE Settings (Tools):
 *   - Board: "AI Thinker ESP32-CAM" (or "ESP32 Wrover Module" if WROVER board)
 *   - Board: "AI Thinker ESP32-CAM" for the common ESP32-CAM + OV2640 module
 *   - PSRAM: "Enabled" for modules fitted with PSRAM; fallback supports no-PSRAM clones
 *   - Flash Mode: "DIO" or "QIO"
 *
 * Streams live MJPEG video on:  http://<ESP32_IP>:81/stream
 * Single JPEG capture on:       http://<ESP32_IP>/capture
 * Status page on:               http://<ESP32_IP>/
 * ============================================================================
 */

#include "esp_camera.h"
#include <WiFi.h>
#include "esp_timer.h"
#include "img_converters.h"
#include "Arduino.h"
#include "soc/soc.h"           // Disable brownout problems
#include "soc/rtc_cntl_reg.h"  // Disable brownout problems
#include "esp_http_server.h"

// ==================== 1. WI-FI SETTINGS (EDIT THESE!) ====================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
// =========================================================================

// ==================== 1B. STATIC NETWORK SETTINGS ========================
// Matches the current Orange Wi-Fi LAN: PC 192.168.11.43/22, gateway .8.1.
// Reserve this address for the ESP32-CAM in the router to prevent conflicts.
IPAddress CAMERA_IP(192, 168, 9, 43);
IPAddress GATEWAY_IP(192, 168, 8, 1);
IPAddress SUBNET_MASK(255, 255, 252, 0);
IPAddress DNS_IP(192, 168, 8, 1);
// =========================================================================

// ==================== 2. CAMERA BOARD MODEL ==============================
// Uncomment ONLY ONE board model matching your hardware:
#define CAMERA_MODEL_AI_THINKER   // Standard ESP32-CAM with microSD & flash LED
// #define CAMERA_MODEL_WROVER_KIT // Freenove / Espressif ESP32-WROVER-CAM
// #define CAMERA_MODEL_ESP_EYE    // Espressif ESP-EYE
// =========================================================================

#if defined(CAMERA_MODEL_AI_THINKER)
  #define PWDN_GPIO_NUM     32
  #define RESET_GPIO_NUM    -1
  #define XCLK_GPIO_NUM      0
  #define SIOD_GPIO_NUM     26
  #define SIOC_GPIO_NUM     27
  #define Y9_GPIO_NUM       35
  #define Y8_GPIO_NUM       34
  #define Y7_GPIO_NUM       39
  #define Y6_GPIO_NUM       36
  #define Y5_GPIO_NUM       21
  #define Y4_GPIO_NUM       19
  #define Y3_GPIO_NUM       18
  #define Y2_GPIO_NUM        5
  #define VSYNC_GPIO_NUM    25
  #define HREF_GPIO_NUM     23
  #define PCLK_GPIO_NUM     22
  #define FLASH_LED_PIN      4
#elif defined(CAMERA_MODEL_WROVER_KIT)
  #define PWDN_GPIO_NUM    -1
  #define RESET_GPIO_NUM   -1
  #define XCLK_GPIO_NUM    21
  #define SIOD_GPIO_NUM    26
  #define SIOC_GPIO_NUM    27
  #define Y9_GPIO_NUM      35
  #define Y8_GPIO_NUM      34
  #define Y7_GPIO_NUM      39
  #define Y6_GPIO_NUM      36
  #define Y5_GPIO_NUM      19
  #define Y4_GPIO_NUM      18
  #define Y3_GPIO_NUM       5
  #define Y2_GPIO_NUM       4
  #define VSYNC_GPIO_NUM   25
  #define HREF_GPIO_NUM    23
  #define PCLK_GPIO_NUM    22
  #define FLASH_LED_PIN    -1
#elif defined(CAMERA_MODEL_ESP_EYE)
  #define PWDN_GPIO_NUM    -1
  #define RESET_GPIO_NUM   -1
  #define XCLK_GPIO_NUM     4
  #define SIOD_GPIO_NUM    18
  #define SIOC_GPIO_NUM    23
  #define Y9_GPIO_NUM      36
  #define Y8_GPIO_NUM      37
  #define Y7_GPIO_NUM      38
  #define Y6_GPIO_NUM      39
  #define Y5_GPIO_NUM      35
  #define Y4_GPIO_NUM      14
  #define Y3_GPIO_NUM      13
  #define Y2_GPIO_NUM      34
  #define VSYNC_GPIO_NUM    5
  #define HREF_GPIO_NUM    27
  #define PCLK_GPIO_NUM    25
  #define FLASH_LED_PIN    -1
#endif

#define PART_BOUNDARY "123456789000000000000987654321"
static const char* _STREAM_CONTENT_TYPE = "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char* _STREAM_BOUNDARY     = "\r\n--" PART_BOUNDARY "\r\n";
static const char* _STREAM_PART         = "Content-Type: image/jpeg\r\nContent-Length: %u\r\nX-Timestamp: %ld.%06ld\r\n\r\n";

httpd_handle_t camera_httpd = NULL;
httpd_handle_t stream_httpd = NULL;

// Handler: GET /
static esp_err_t index_handler(httpd_req_t *req) {
  String ip = WiFi.localIP().toString();
  String html = "<!DOCTYPE html><html><head><title>FIREYE ESP32-CAM</title></head>"
                "<body style='background:#0b0e11;color:#eaecef;font-family:sans-serif;padding:24px;'>"
                "<h2 style='color:#fcd535;'>FIREYE V2 — ESP32-CAM Live Node</h2>"
                "<p>Stream URL for FIREYE Dashboard: <code style='color:#0ecb81;'>http://" + ip + ":81/stream</code></p>"
                "<p>Wi-Fi RSSI: " + String(WiFi.RSSI()) + " dBm</p>"
                "<p>Camera status: <a style='color:#fcd535' href='http://" + ip + "/status'>check /status</a></p>"
                "<p>The preview is not embedded here so it cannot occupy the camera while FIREYE GCS is connected.</p>"
                "<p>For a temporary browser preview, open <a style='color:#0ecb81' href='http://" + ip + ":81/stream'>/stream</a>, then close it before connecting the dashboard.</p>"
                "</body></html>";
  httpd_resp_set_type(req, "text/html");
  return httpd_resp_send(req, html.c_str(), html.length());
}

// Handler: GET /status
static esp_err_t status_handler(httpd_req_t *req) {
  String json = "{\"device\":\"ESP32-CAM\",\"ip\":\"" + WiFi.localIP().toString() +
                "\",\"rssi\":" + String(WiFi.RSSI()) +
                ",\"mac\":\"" + WiFi.macAddress() + "\"" +
                ",\"psram\":" + String(psramFound() ? "true" : "false") +
                ",\"stream_url\":\"http://" + WiFi.localIP().toString() + ":81/stream\"}";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  return httpd_resp_send(req, json.c_str(), json.length());
}

// Handler: GET /capture
static esp_err_t capture_handler(httpd_req_t *req) {
  camera_fb_t * fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("[CAM] Capture failed");
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }

  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Content-Disposition", "inline; filename=capture.jpg");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");

  esp_err_t res = httpd_resp_send(req, (const char *)fb->buf, fb->len);
  esp_camera_fb_return(fb);
  return res;
}

// Handler: GET /stream (Continuous MJPEG stream on Port 81)
static esp_err_t stream_handler(httpd_req_t *req) {
  camera_fb_t * fb = NULL;
  struct timeval _timestamp;
  esp_err_t res = ESP_OK;
  size_t _jpg_buf_len = 0;
  uint8_t * _jpg_buf = NULL;
  char part_buf[128];

  res = httpd_resp_set_type(req, _STREAM_CONTENT_TYPE);
  if (res != ESP_OK) return res;

  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "X-Framerate", "25");

  Serial.println("[STREAM] Client connected to /stream");

  while (true) {
    fb = esp_camera_fb_get();
    if (!fb) {
      Serial.println("[STREAM] Camera capture failed");
      res = ESP_FAIL;
    } else {
      _timestamp.tv_sec = fb->timestamp.tv_sec;
      _timestamp.tv_usec = fb->timestamp.tv_usec;

      if (fb->format != PIXFORMAT_JPEG) {
        bool jpeg_converted = frame2jpg(fb, 80, &_jpg_buf, &_jpg_buf_len);
        esp_camera_fb_return(fb);
        fb = NULL;
        if (!jpeg_converted) {
          Serial.println("[STREAM] JPEG compression failed");
          res = ESP_FAIL;
        }
      } else {
        _jpg_buf_len = fb->len;
        _jpg_buf = fb->buf;
      }
    }

    if (res == ESP_OK) {
      res = httpd_resp_send_chunk(req, _STREAM_BOUNDARY, strlen(_STREAM_BOUNDARY));
    }
    if (res == ESP_OK) {
      size_t hlen = snprintf(part_buf, sizeof(part_buf), _STREAM_PART,
                             _jpg_buf_len, _timestamp.tv_sec, _timestamp.tv_usec);
      res = httpd_resp_send_chunk(req, part_buf, hlen);
    }
    if (res == ESP_OK) {
      res = httpd_resp_send_chunk(req, (const char *)_jpg_buf, _jpg_buf_len);
    }

    if (fb) {
      esp_camera_fb_return(fb);
      fb = NULL;
      _jpg_buf = NULL;
    } else if (_jpg_buf) {
      free(_jpg_buf);
      _jpg_buf = NULL;
    }

    if (res != ESP_OK) {
      Serial.println("[STREAM] Client disconnected");
      break;
    }
  }
  return res;
}

void startCameraServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;
  config.ctrl_port   = 32768;

  httpd_uri_t index_uri   = { .uri = "/",        .method = HTTP_GET, .handler = index_handler,   .user_ctx = NULL };
  httpd_uri_t status_uri  = { .uri = "/status",  .method = HTTP_GET, .handler = status_handler,  .user_ctx = NULL };
  httpd_uri_t capture_uri = { .uri = "/capture", .method = HTTP_GET, .handler = capture_handler, .user_ctx = NULL };

  if (httpd_start(&camera_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(camera_httpd, &index_uri);
    httpd_register_uri_handler(camera_httpd, &status_uri);
    httpd_register_uri_handler(camera_httpd, &capture_uri);
  }

  httpd_config_t stream_config = HTTPD_DEFAULT_CONFIG();
  stream_config.server_port = 81;
  stream_config.ctrl_port   = 32769;

  httpd_uri_t stream_uri = { .uri = "/stream", .method = HTTP_GET, .handler = stream_handler, .user_ctx = NULL };

  if (httpd_start(&stream_httpd, &stream_config) == ESP_OK) {
    httpd_register_uri_handler(stream_httpd, &stream_uri);
  }
}

bool initCameraWithFallback() {
  // Power-cycle camera sensor via PWDN pin to clear any stuck SCCB/I2C state
  if (PWDN_GPIO_NUM >= 0) {
    pinMode(PWDN_GPIO_NUM, OUTPUT);
    digitalWrite(PWDN_GPIO_NUM, HIGH);
    delay(100);
    digitalWrite(PWDN_GPIO_NUM, LOW);
    delay(100);
  }

  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = Y2_GPIO_NUM;
  config.pin_d1       = Y3_GPIO_NUM;
  config.pin_d2       = Y4_GPIO_NUM;
  config.pin_d3       = Y5_GPIO_NUM;
  config.pin_d4       = Y6_GPIO_NUM;
  config.pin_d5       = Y7_GPIO_NUM;
  config.pin_d6       = Y8_GPIO_NUM;
  config.pin_d7       = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  bool has_psram = psramFound();
  Serial.printf("[INFO] PSRAM detected: %s\n", has_psram ? "YES" : "NO (using internal DRAM fallback)");

  if (has_psram) {
    config.frame_size   = FRAMESIZE_VGA; // 640x480
    config.jpeg_quality = 12;
    config.fb_count     = 2;
    config.fb_location  = CAMERA_FB_IN_PSRAM;
    config.grab_mode    = CAMERA_GRAB_LATEST;
  } else {
    // No-PSRAM clones have limited internal heap. Start at QQVGA; QVGA can
    // still fail after Wi-Fi/camera allocations on some ESP32-CAM variants.
    config.frame_size   = FRAMESIZE_QQVGA; // 160x120 conservative internal-RAM mode
    config.jpeg_quality = 18;
    config.fb_count     = 1;
    config.fb_location  = CAMERA_FB_IN_DRAM;
    config.grab_mode    = CAMERA_GRAB_WHEN_EMPTY;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[WARN] Camera init at 20MHz failed (0x%x). Retrying at 10MHz XCLK...\n", err);
    esp_camera_deinit();
    delay(200);
    config.xclk_freq_hz = 10000000; // More stable on clone OV2640 / Arduino ESP32 v3.x
    config.fb_location  = has_psram ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
    err = esp_camera_init(&config);
  }

  if (err != ESP_OK && !has_psram) {
    Serial.printf("[WARN] Camera init still failed (0x%x). Retrying no-PSRAM at 8MHz / QQVGA...\n", err);
    esp_camera_deinit();
    delay(250);
    config.xclk_freq_hz = 8000000;
    config.frame_size = FRAMESIZE_QQVGA;
    config.fb_count = 1;
    config.fb_location = CAMERA_FB_IN_DRAM;
    config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
    err = esp_camera_init(&config);
  }

  if (err != ESP_OK) {
    Serial.printf("[ERROR] Camera init failed with error 0x%x\n", err);
    Serial.println("Check: 1) Power ESP32-CAM from stable 5V (not weak 3.3V)");
    Serial.println("       2) Reseat OV2640 camera ribbon cable");
    Serial.println("       3) Select the exact camera pin map (AI Thinker ESP32-CAM is the common OV2640 module)");
    Serial.println("       4) The I2C/SCCB timeout means the sensor did not answer: reseat ribbon, check orientation and camera module");
    Serial.println("       5) If PSRAM is absent, select PSRAM Disabled; this firmware falls back to 160x120");
    Serial.println("       6) Use a stable regulated 5V supply capable of at least 500mA; USB-UART 3.3V is not camera power");
    Serial.println("       Note: no Wi-Fi server starts until camera initialization succeeds; an HTTP error before that is expected.");
    return false;
  }

  sensor_t * s = esp_camera_sensor_get();
  if (s != NULL) {
    s->set_vflip(s, 0);
    s->set_hmirror(s, 0);
  }
  return true;
}

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);

  Serial.begin(115200);
  Serial.setDebugOutput(false);
  Serial.println();
  Serial.println("==========================================");
  Serial.println("   FIREYE V2 — ESP32-CAM INITIALIZING     ");
  Serial.println("==========================================");

  if (FLASH_LED_PIN >= 0) {
    pinMode(FLASH_LED_PIN, OUTPUT);
    digitalWrite(FLASH_LED_PIN, LOW);
  }

  if (!initCameraWithFallback()) {
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  if (!WiFi.config(CAMERA_IP, GATEWAY_IP, SUBNET_MASK, DNS_IP)) {
    Serial.println("[WARN] Static IP setup failed; continuing with DHCP.");
  } else {
    Serial.print("Static IP configured: ");
    Serial.println(CAMERA_IP);
  }
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Connecting to Wi-Fi: ");
  Serial.println(WIFI_SSID);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    attempts++;
    if (attempts > 40) {
      Serial.println("\n[WARN] Still connecting... Check SSID/Password or 2.4GHz Wi-Fi band.");
      attempts = 0;
    }
  }

  Serial.println("\n[OK] Wi-Fi Connected!");
  startCameraServer();

  Serial.println("------------------------------------------");
  Serial.print("ESP32-CAM IP Address : ");
  Serial.println(WiFi.localIP());
  Serial.print("FIREYE Stream URL    : http://");
  Serial.print(WiFi.localIP());
  Serial.println(":81/stream");
  Serial.print("Preview Page         : http://");
  Serial.println(WiFi.localIP());
  Serial.println("------------------------------------------");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[WARN] Wi-Fi lost. Reconnecting...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startWait < 10000) {
      delay(500);
      Serial.print(".");
    }
    if (WiFi.status() == WL_CONNECTED) {
      Serial.print("\n[OK] Wi-Fi Reconnected! IP: ");
      Serial.println(WiFi.localIP());
    }
  }
  delay(2000);
}
