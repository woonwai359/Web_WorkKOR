// Smart Locker 3 ตู้ บน Wokwi: เปิดตู้จากเว็บเท่านั้น
// บอร์ดส่งสถานะจริงของทุกตู้ขึ้นเว็บ (มีของไหม ประตูปิดไหม) แล้วรับคำสั่งเปิดกับสีไฟกลับมา
// เซอร์โว = ประตู, สวิตช์เลื่อน = เซนเซอร์มีของ, ไฟ = สถานะ, บัซเซอร์ = เสียงเตือน
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

const char *SERVER = "https://web-work-kor.vercel.app";
// ต้องตรงกับ DEVICE_KEY ใน Vercel ลิงก์ Wokwi ใครก็เปิดดูได้ จึงใช้คีย์สำหรับทดลองเท่านั้น
const char *DEVICE_KEY = "ใส่คีย์ตรงนี้";

struct Locker {
  const char *number;  // เว็บจะสร้างช่องชื่อนี้ให้เอง
  int servoPin;
  int itemPin;
  char light[8];
  unsigned long openedAt;  // 0 = ประตูปิด
  bool item;
  Servo door;
};

Locker lockers[] = {
  {"T1", 18, 32, "off", 0, false, Servo()},
  {"T2", 19, 33, "off", 0, false, Servo()},
  {"T3", 21, 25, "off", 0, false, Servo()},
};
const int COUNT = sizeof lockers / sizeof lockers[0];

const int PIN_LIGHTS = 4;
const int PIN_BUZZER = 15;
const int CLOSED_ANGLE = 0;
const int OPEN_ANGLE = 90;
const unsigned long REPORT_MS = 3000;  // ส่งทุก 3 วินาที หรือทันทีเมื่อเซนเซอร์เปลี่ยน
const unsigned long DOOR_MS = 8000;    // ประตูเปิดค้างแล้วปิดเอง

Adafruit_NeoPixel lights(COUNT, PIN_LIGHTS, NEO_GRB + NEO_KHZ800);
SemaphoreHandle_t mutex;  // งานเครือข่ายกับงานแสดงผลใช้ lockers ร่วมกัน
volatile bool changed = false;

String report() {
  JsonDocument doc;
  JsonArray list = doc["lockers"].to<JsonArray>();
  xSemaphoreTake(mutex, portMAX_DELAY);
  for (Locker &l : lockers) {
    JsonObject o = list.add<JsonObject>();
    o["number"] = l.number;
    o["item"] = l.item;
    o["closed"] = l.openedAt == 0;
  }
  xSemaphoreGive(mutex);
  String body;
  serializeJson(doc, body);
  return body;
}

// คำตอบจากเว็บ: {"open":["T1"],"lights":{"T1":"red",...}}
void apply(const String &reply) {
  JsonDocument doc;
  if (deserializeJson(doc, reply)) {
    Serial.println("อ่านคำตอบจากเว็บไม่ได้");
    return;
  }
  xSemaphoreTake(mutex, portMAX_DELAY);
  for (Locker &l : lockers) {
    const char *light = doc["lights"][l.number] | "off";
    if (strcmp(l.light, light)) Serial.printf("ตู้ %s: ไฟ %s -> %s\n", l.number, l.light, light);
    strlcpy(l.light, light, sizeof l.light);
    for (JsonVariant number : doc["open"].as<JsonArray>()) {
      if (number.as<String>() != l.number) continue;
      l.openedAt = max(1UL, millis());
      changed = true;
      Serial.printf(">>> เว็บสั่งเปิดตู้ %s\n", l.number);
    }
  }
  xSemaphoreGive(mutex);
}

// แยกไปอีกคอร์ ประตูและไฟจึงไม่สะดุดระหว่างรอเว็บ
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
    changed = false;
    http.begin(client, String(SERVER) + "/api/device/sync");
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Key", DEVICE_KEY);
    int code = http.POST(report());
    if (code == 200) apply(http.getString());
    if (code != last) {
      if (code == 200) Serial.println("เชื่อมกับเว็บแล้ว กดฝากหรือรับของบนเว็บได้เลย");
      else if (code == 401) Serial.println("คีย์ไม่ตรง: ตรวจ DEVICE_KEY ในโค้ดนี้กับใน Vercel แล้ว Redeploy");
      else Serial.printf("ติดต่อเว็บไม่ได้ (%d) จะลองใหม่\n", code);
    }
    last = code;
    http.end();
    for (unsigned long start = millis(); millis() - start < REPORT_MS && !changed;) delay(50);
  }
}

uint32_t colorOf(const char *light, bool blink) {
  if (!strcmp(light, "green")) return lights.Color(0, 160, 60);
  if (!strcmp(light, "red")) return lights.Color(180, 0, 20);
  if (!strcmp(light, "blue")) return lights.Color(0, 60, 220);
  if (!strcmp(light, "yellow")) return lights.Color(220, 150, 0);
  if (!strcmp(light, "alarm") && blink) return lights.Color(255, 0, 0);
  return 0;  // off = ปิดซ่อม หรือยังไม่ได้เชื่อมกับเว็บ
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  for (Locker &l : lockers) {
    pinMode(l.itemPin, INPUT_PULLUP);
    l.item = digitalRead(l.itemPin) == HIGH;
    l.door.setPeriodHertz(50);
    l.door.attach(l.servoPin, 500, 2400);
    l.door.write(CLOSED_ANGLE);
  }
  lights.begin();
  lights.show();
  mutex = xSemaphoreCreateMutex();
  xTaskCreatePinnedToCore(network, "network", 16384, nullptr, 1, nullptr, 0);
}

void loop() {
  bool blink = (millis() / 300) % 2;
  bool alarm = false;

  xSemaphoreTake(mutex, portMAX_DELAY);
  for (int i = 0; i < COUNT; i++) {
    Locker &l = lockers[i];
    bool item = digitalRead(l.itemPin) == HIGH;
    if (item != l.item) {
      l.item = item;
      changed = true;
      Serial.printf("ตู้ %s: %s\n", l.number, item ? "มีของ" : "ไม่มีของ");
    }
    if (l.openedAt && millis() - l.openedAt > DOOR_MS) {
      l.openedAt = 0;
      changed = true;
      Serial.printf("<<< ตู้ %s ปิดแล้ว\n", l.number);
    }
    int angle = l.openedAt ? OPEN_ANGLE : CLOSED_ANGLE;
    if (l.door.read() != angle) l.door.write(angle);
    if (!strcmp(l.light, "alarm")) alarm = true;
    // ตู้ที่กำลังเปิดกะพริบสีขาว
    lights.setPixelColor(i, l.openedAt && blink ? lights.Color(255, 255, 255) : colorOf(l.light, blink));
  }
  xSemaphoreGive(mutex);

  lights.show();
  // เสียงแบบสั้นๆ ไม่ใช้ tone() เพราะแย่งตัวจับเวลากับเซอร์โว
  if (alarm && blink) {
    for (int i = 0; i < 25; i++) {
      digitalWrite(PIN_BUZZER, i % 2);
      delayMicroseconds(500);
    }
    digitalWrite(PIN_BUZZER, LOW);
  }
  delay(20);
}
