// Smart Locker บน Wokwi: สั่งงานผ่านเว็บเท่านั้น บอร์ดแค่ถามเว็บแล้วแสดงผล
// ไฟ 12 ดวง = ตู้ 12 ช่องเรียงตามเว็บ, รีเลย์ = กลอน, บัซเซอร์ = เสียงเตือน
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

const char *SERVER = "https://web-work-kor.vercel.app";
// ต้องตรงกับ DEVICE_KEY ใน Vercel ลิงก์ Wokwi ใครก็เปิดดูได้ จึงใช้คีย์สำหรับทดลองเท่านั้น
const char *DEVICE_KEY = "ใส่คีย์ตรงนี้";

const int PIN_LIGHTS = 4;
const int PIN_RELAY = 23;
const int PIN_BUZZER = 15;
const int MAX_LOCKERS = 12;
const unsigned long POLL_MS = 3000;    // ถามเว็บทุก 3 วินาที คำสั่งเปิดหมดอายุใน 1 นาที
const unsigned long UNLOCK_MS = 5000;  // เปิดกลอนค้างไว้เท่านี้

struct Locker {
  char number[11];
  char light[8];
  unsigned long openedAt;  // 0 = ปิดอยู่
};

Adafruit_NeoPixel lights(MAX_LOCKERS, PIN_LIGHTS, NEO_GRB + NEO_KHZ800);
Locker lockers[MAX_LOCKERS];
int count = 0;
SemaphoreHandle_t mutex;  // งานเครือข่ายกับงานแสดงผลใช้ lockers ร่วมกัน

// คำตอบจากเว็บ: {"open":["A1"],"lights":{"A1":"red",...}}
void apply(const String &reply) {
  JsonDocument doc;
  if (deserializeJson(doc, reply)) {
    Serial.println("อ่านคำตอบจากเว็บไม่ได้");
    return;
  }
  xSemaphoreTake(mutex, portMAX_DELAY);
  int i = 0;
  for (JsonPair item : doc["lights"].as<JsonObject>()) {
    if (i == MAX_LOCKERS) break;
    Locker &l = lockers[i++];
    const char *light = item.value() | "off";
    if (strcmp(l.number, item.key().c_str())) l.openedAt = 0;
    else if (strcmp(l.light, light)) Serial.printf("ช่อง %s: %s -> %s\n", l.number, l.light, light);
    strlcpy(l.number, item.key().c_str(), sizeof l.number);
    strlcpy(l.light, light, sizeof l.light);
  }
  count = i;
  for (JsonVariant number : doc["open"].as<JsonArray>()) {
    for (int j = 0; j < count; j++) {
      if (number.as<String>() != lockers[j].number) continue;
      lockers[j].openedAt = max(1UL, millis());
      Serial.printf(">>> เว็บสั่งเปิดช่อง %s\n", lockers[j].number);
    }
  }
  xSemaphoreGive(mutex);
}

// แยกไปอีกคอร์ ไฟกะพริบจึงไม่สะดุดระหว่างรอเว็บ
void network(void *) {
  WiFiClientSecure client;
  client.setInsecure();  // ไม่ตรวจใบรับรอง ใช้กับการจำลองเท่านั้น บอร์ดจริงต้องใช้ setCACert
  HTTPClient http;
  http.setReuse(true);
  int last = 0;

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("กำลังต่อ Wi-Fi...");
      WiFi.begin("Wokwi-GUEST", "", 6);
      for (int i = 0; i < 100 && WiFi.status() != WL_CONNECTED; i++) delay(100);
      continue;
    }
    http.begin(client, String(SERVER) + "/api/device/commands");
    http.addHeader("X-Device-Key", DEVICE_KEY);
    int code = http.GET();
    if (code == 200) apply(http.getString());
    if (code != last) {
      if (code == 200) Serial.println("เชื่อมกับเว็บแล้ว กดฝากหรือรับของบนเว็บได้เลย");
      else if (code == 401) Serial.println("คีย์ไม่ตรง: ตรวจ DEVICE_KEY ในโค้ดนี้กับใน Vercel แล้ว Redeploy");
      else Serial.printf("ติดต่อเว็บไม่ได้ (%d) จะลองใหม่\n", code);
    }
    last = code;
    http.end();
    delay(POLL_MS);
  }
}

uint32_t colorOf(const char *light, bool blink) {
  if (!strcmp(light, "green")) return lights.Color(0, 160, 60);
  if (!strcmp(light, "red")) return lights.Color(180, 0, 20);
  if (!strcmp(light, "blue")) return lights.Color(0, 60, 220);
  if (!strcmp(light, "yellow")) return lights.Color(220, 150, 0);
  if (!strcmp(light, "alarm") && blink) return lights.Color(255, 0, 0);
  return 0;  // off = ปิดซ่อม
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  lights.begin();
  lights.show();
  mutex = xSemaphoreCreateMutex();
  xTaskCreatePinnedToCore(network, "network", 16384, nullptr, 1, nullptr, 0);
}

void loop() {
  bool blink = (millis() / 300) % 2;
  bool unlocked = false, alarm = false;

  xSemaphoreTake(mutex, portMAX_DELAY);
  for (int i = 0; i < count; i++) {
    Locker &l = lockers[i];
    if (l.openedAt && millis() - l.openedAt > UNLOCK_MS) {
      l.openedAt = 0;
      Serial.printf("<<< ช่อง %s ล็อกแล้ว\n", l.number);
    }
    if (l.openedAt) unlocked = true;
    if (!strcmp(l.light, "alarm")) alarm = true;
    // ช่องที่กำลังเปิดกะพริบสีขาว จะได้รู้ว่าช่องไหน
    lights.setPixelColor(i, l.openedAt && blink ? lights.Color(255, 255, 255) : colorOf(l.light, blink));
  }
  xSemaphoreGive(mutex);

  lights.show();
  digitalWrite(PIN_RELAY, unlocked);
  if (alarm && blink) tone(PIN_BUZZER, 1200);
  else noTone(PIN_BUZZER);
  delay(30);
}
