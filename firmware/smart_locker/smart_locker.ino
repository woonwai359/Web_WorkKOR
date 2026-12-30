// โปรแกรมตู้ 1 ช่องสำหรับ ESP32 (ยังไม่ได้ลองกับบอร์ดจริง)
// PIN และใบหน้าตรวจบนเว็บทั้งหมด บอร์ดทำแค่: รับคำสั่งเปิด แสดงสีไฟ และส่งค่าประตูกับน้ำหนัก
//
// ไลบรารี (Arduino IDE > Library Manager): ArduinoJson 7, Adafruit NeoPixel, HX711 ของ Bogdan Necula

#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <HX711.h>
#include <WiFi.h>
#include "secrets.h"

const char *LOCKER = "A1";  // ต้องตรงกับเลขช่องในเว็บ

// ขาที่ต่อ
const int PIN_RELAY = 26;   // คุมกลอนโซลินอยด์ 12V ผ่านรีเลย์
const int PIN_LED = 27;     // WS2812B
const int PIN_BUZZER = 25;  // บัซเซอร์แบบ active
const int PIN_DOOR = 33;    // reed switch ต่อลง GND (ปิดประตู = LOW)
const int PIN_HX_DT = 16;
const int PIN_HX_SCK = 4;

const int RELAY_ON = HIGH;          // โมดูลรีเลย์บางรุ่นทำงานด้วย LOW ให้สลับตรงนี้
const int LED_COUNT = 8;
const float SCALE_FACTOR = 420.0;   // ต้องคาลิเบรตด้วยของที่รู้น้ำหนัก
const unsigned long UNLOCK_MS = 4000;
const unsigned long DOOR_ALARM_MS = 30000;

Adafruit_NeoPixel strip(LED_COUNT, PIN_LED, NEO_GRB + NEO_KHZ800);
HX711 scale;

String light = "off";
unsigned long unlockedAt = 0, openedAt = 0, lastPoll = 0, lastReport = 0;
bool lastClosed = true;
long lastWeight = 0;

bool request(const char *method, const String &path, const String &body, String &reply) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.setTimeout(3000);
  http.begin(String(SERVER_URL) + path);
  http.addHeader("Accept", "application/json");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  int code = strcmp(method, "POST") == 0 ? http.POST(body) : http.GET();
  if (code == 200) reply = http.getString();
  else Serial.printf("%s %s -> %d\n", method, path.c_str(), code);
  http.end();
  return code == 200;
}

void pollCommands() {
  String reply;
  if (!request("GET", "/api/device/commands", "", reply)) return;
  JsonDocument doc;
  if (deserializeJson(doc, reply)) return;

  for (JsonVariant number : doc["open"].as<JsonArray>()) {
    if (number.as<String>() == LOCKER) {
      digitalWrite(PIN_RELAY, RELAY_ON);
      unlockedAt = millis();
      Serial.println("unlock");
    }
  }
  light = doc["lights"][LOCKER] | "off";
}

void report(bool closed, long grams) {
  JsonDocument doc;
  doc["locker"] = LOCKER;
  doc["door_closed"] = closed;
  doc["weight_grams"] = grams;
  String body, reply;
  serializeJson(doc, body);
  request("POST", "/api/device/status", body, reply);
}

// สีตรงกับหน้าเว็บ: green, red, blue, yellow, alarm (แดงกะพริบ + เสียง), off
void showLight() {
  bool blink = (millis() / 400) % 2;
  uint32_t color = 0;
  if (light == "green") color = strip.Color(0, 160, 60);
  else if (light == "red") color = strip.Color(180, 0, 20);
  else if (light == "blue") color = strip.Color(0, 60, 200);
  else if (light == "yellow") color = strip.Color(200, 140, 0);
  else if (light == "alarm" && blink) color = strip.Color(255, 0, 0);
  strip.fill(color);
  strip.show();

  bool doorTooLong = openedAt && millis() - openedAt > DOOR_ALARM_MS;
  digitalWrite(PIN_BUZZER, (light == "alarm" || doorTooLong) && blink);
}

void setup() {
  Serial.begin(115200);
  digitalWrite(PIN_RELAY, !RELAY_ON);
  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_DOOR, INPUT_PULLUP);
  strip.begin();
  strip.setBrightness(80);

  scale.begin(PIN_HX_DT, PIN_HX_SCK);
  scale.set_scale(SCALE_FACTOR);
  if (scale.wait_ready_timeout(2000)) scale.tare();  // เปิดเครื่องตอนตู้ว่าง

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print('.');
  }
  Serial.println(WiFi.localIP());
}

void loop() {
  unsigned long now = millis();

  if (unlockedAt && now - unlockedAt > UNLOCK_MS) {
    digitalWrite(PIN_RELAY, !RELAY_ON);
    unlockedAt = 0;
  }

  bool closed = digitalRead(PIN_DOOR) == LOW;
  if (closed) openedAt = 0;
  else if (!openedAt) openedAt = now;

  if (now - lastPoll >= 1000) {
    lastPoll = now;
    pollCommands();
  }

  long grams = scale.is_ready() ? lround(scale.get_units(1)) : lastWeight;
  // ส่งทันทีเมื่อประตูหรือน้ำหนักเปลี่ยน และส่งซ้ำทุก 5 วินาที
  if (closed != lastClosed || labs(grams - lastWeight) >= 10 || now - lastReport >= 5000) {
    lastClosed = closed;
    lastWeight = grams;
    lastReport = now;
    report(closed, grams);
  }

  showLight();
  delay(20);
}
