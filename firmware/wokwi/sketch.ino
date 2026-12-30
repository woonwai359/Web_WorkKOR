// Smart Locker 3 ตู้ บน Wokwi
// จองบนเว็บ -> กด PIN ที่ตู้ -> ใส่ของ -> กด PIN ที่ตู้อีกครั้ง -> สแกนหน้าบนเว็บ -> กดเปิดที่ตู้
// แป้นกด: A/B/C เลือกตู้, ตัวเลข = PIN, # = ยืนยันหรือเปิด, * = ปิดตู้, D = ล้าง
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>
#include <HTTPClient.h>
#include <Keypad.h>
#include <LiquidCrystal_I2C.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

const char *HOST = "web-work-kor.vercel.app";
// ต้องตรงกับ DEVICE_KEY ใน Vercel ลิงก์ Wokwi ใครก็เปิดดูได้ จึงใช้คีย์สำหรับทดลองเท่านั้น
const char *DEVICE_KEY = "ใส่คีย์ตรงนี้";

struct Locker {
  const char *number;  // เว็บจะสร้างช่องชื่อนี้ให้เอง
  int servoPin;
  int itemPin;
  char light[8];
  bool open;
  bool item;
  bool ready;  // สแกนหน้าผ่านแล้ว รอกดเปิด
  Servo door;
};

Locker lockers[] = {
  {"T1", 18, 32, "off", false, false, false, Servo()},
  {"T2", 19, 33, "off", false, false, false, Servo()},
  {"T3", 23, 25, "off", false, false, false, Servo()},
};
const int COUNT = sizeof lockers / sizeof lockers[0];

const int PIN_LIGHTS = 4;
const int PIN_BUZZER = 15;
const int CLOSED_ANGLE = 0;
const int OPEN_ANGLE = 90;

char keys[4][4] = {{'1', '2', '3', 'A'}, {'4', '5', '6', 'B'}, {'7', '8', '9', 'C'}, {'*', '0', '#', 'D'}};
byte rowPins[4] = {13, 14, 27, 26};
byte colPins[4] = {16, 17, 5, 12};
Keypad keypad(makeKeymap(keys), rowPins, colPins, 4, 4);
LiquidCrystal_I2C lcd(0x27, 16, 2);
Adafruit_NeoPixel lights(COUNT, PIN_LIGHTS, NEO_GRB + NEO_KHZ800);

// งานเครือข่ายอยู่อีกคอร์ ใช้ข้อมูลร่วมกันผ่าน mutex
SemaphoreHandle_t mutex;
volatile bool changed = true;  // ตู้เปลี่ยน ต้องส่งขึ้นเว็บ
volatile bool poked = false;   // เว็บบอกว่ามีอะไรเปลี่ยน
struct Press {
  int locker;
  char pin[7];  // ว่าง = กดเปิดหลังสแกนหน้า
};
QueueHandle_t presses;

int selected = -1;
String typed;
char line1[17] = "Smart Locker", line2[17] = "Connecting...";
volatile bool redraw = true;
volatile int beeps = 0;

void show(const char *a, const char *b) {
  xSemaphoreTake(mutex, portMAX_DELAY);
  strlcpy(line1, a, sizeof line1);
  strlcpy(line2, b, sizeof line2);
  redraw = true;
  xSemaphoreGive(mutex);
}

void home() {
  selected = -1;
  typed = "";
  show("Select locker", "A=T1 B=T2 C=T3");
}

// ---------- เครือข่าย ----------
WiFiClientSecure secure;
HTTPClient http;
WiFiClient plain;
PubSubClient mqtt(plain);
String topic = String("smart-locker/") + HOST;

int post(const char *path, JsonDocument &body, JsonDocument &reply) {
  String text;
  serializeJson(body, text);
  http.begin(secure, String("https://") + HOST + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  int code = http.POST(text);
  if (code == 200 && deserializeJson(reply, http.getString())) code = -100;
  http.end();
  return code;
}

// บอกหน้าเว็บทุกเครื่องให้ดึงข้อมูลใหม่ ไม่มีข้อมูลอื่นส่งไปด้วย
void announce() {
  mqtt.publish(topic.c_str(), "1");
}

void sync() {
  static int last = 0;
  JsonDocument body, reply;
  bool mine = changed;
  changed = false;
  poked = false;
  JsonArray list = body["lockers"].to<JsonArray>();
  xSemaphoreTake(mutex, portMAX_DELAY);
  for (Locker &l : lockers) {
    JsonObject o = list.add<JsonObject>();
    o["number"] = l.number;
    o["item"] = l.item;
    o["closed"] = !l.open;
  }
  xSemaphoreGive(mutex);

  int code = post("/api/device/sync", body, reply);
  if (code != last) {
    if (code == 200) {
      Serial.println("เชื่อมกับเว็บแล้ว");
      home();
    } else if (code == 401) {
      Serial.println("คีย์ไม่ตรง: ตรวจ DEVICE_KEY ในโค้ดนี้กับใน Vercel แล้ว Redeploy");
      show("DEVICE_KEY", "does not match");
    } else {
      Serial.printf("ติดต่อเว็บไม่ได้ (%d) จะลองใหม่\n", code);
      show("Web offline", "Retrying...");
    }
  }
  last = code;
  if (code != 200) {
    changed = mine;
    return;
  }

  xSemaphoreTake(mutex, portMAX_DELAY);
  for (Locker &l : lockers) {
    const char *light = reply["lights"][l.number] | "off";
    if (strcmp(l.light, light)) Serial.printf("ตู้ %s: ไฟ %s -> %s\n", l.number, l.light, light);
    strlcpy(l.light, light, sizeof l.light);
    bool ready = false;
    for (JsonVariant n : reply["ready"].as<JsonArray>()) ready |= n.as<String>() == l.number;
    if (ready && !l.ready) {
      Serial.printf("ตู้ %s: สแกนหน้าผ่านแล้ว กดตัวอักษรของตู้ แล้วกด # เพื่อเปิด\n", l.number);
      beeps = 3;
    }
    l.ready = ready;
    for (JsonVariant n : reply["open"].as<JsonArray>()) {
      if (n.as<String>() != l.number) continue;
      l.open = true;  // ผู้ดูแลสั่งเปิดจากเว็บ
      changed = true;
      Serial.printf(">>> ผู้ดูแลเปิดตู้ %s\n", l.number);
    }
  }
  xSemaphoreGive(mutex);
  if (mine) announce();
}

void sendPress(const Press &p) {
  Locker &l = lockers[p.locker];
  JsonDocument body, reply;
  body["number"] = l.number;
  if (p.pin[0]) body["pin"] = p.pin;
  else body["open"] = true;
  int code = post("/api/device/key", body, reply);
  String result = code == 200 ? reply["result"].as<String>() : "error";
  Serial.printf("ตู้ %s: %s\n", l.number, result.c_str());

  char title[17];
  snprintf(title, sizeof title, "Locker %s", l.number);
  if (result == "open") {
    l.open = true;
    changed = true;
    beeps = 1;
    show("Door open", "* = close door");
  } else if (result == "scan") show("Scan your face", "on phone website");
  else if (result == "ready") show("Verified!", "Press # to open");
  else if (result == "pin") show(title, "Enter PIN first");
  else if (result == "wrong") {
    char left[17];
    snprintf(left, sizeof left, "%d tries left", reply["left"].as<int>());
    beeps = 2;
    show("Wrong PIN", left);
  } else if (result == "email") show("Too many tries", "Check your email");
  else if (result == "locked") show("Locker locked", "Call admin");
  else if (result == "wait") show("Locked for now", "Try in 5 min");
  else if (result == "empty") show(title, "No booking");
  else show("Web offline", "Try again");
  announce();
}

void network(void *) {
  secure.setInsecure();  // ไม่ตรวจใบรับรอง ใช้กับการจำลองเท่านั้น บอร์ดจริงต้องใช้ setCACert
  http.setReuse(true);
  mqtt.setServer("broker.hivemq.com", 1883);
  mqtt.setCallback([](char *, byte *, unsigned int) { poked = true; });
  unsigned long lastSync = 0, lastTry = 0;

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("กำลังต่อ Wi-Fi...");
      WiFi.begin("Wokwi-GUEST", "", 6);
      for (int i = 0; i < 100 && WiFi.status() != WL_CONNECTED; i++) delay(100);
      continue;
    }
    if (!mqtt.loop() && (!lastTry || millis() - lastTry > 10000)) {
      lastTry = millis();
      String id = "board-" + String((uint32_t)esp_random(), HEX);
      if (mqtt.connect(id.c_str())) {
        mqtt.subscribe(topic.c_str());
        Serial.println("ช่องเรียลไทม์พร้อม");
      }
    }
    Press p;
    if (xQueueReceive(presses, &p, 0)) sendPress(p);
    // ปกติรอสัญญาณเรียลไทม์ และส่งซ้ำทุก 8 วินาทีให้เว็บรู้ว่ายังออนไลน์
    unsigned long every = mqtt.connected() ? 8000 : 3000;
    if (changed || poked || !lastSync || millis() - lastSync > every) {
      sync();
      lastSync = millis();
      if (changed) delay(300);
    }
    delay(20);
  }
}

// ---------- หน้าตู้ ----------
void press(char key) {
  if (key >= 'A' && key <= 'C') {
    selected = key - 'A';
    typed = "";
    Locker &l = lockers[selected];
    char title[17];
    snprintf(title, sizeof title, "Locker %s", l.number);
    if (l.open) show(title, "* = close door");
    else if (l.ready) show(title, "Press # to open");
    else show(title, "PIN then #");
  } else if (key == 'D') {
    home();
  } else if (key == '*') {
    // ปิดตู้ที่เลือก หรือตู้ที่เปิดอยู่
    for (int i = 0; i < COUNT; i++) {
      if (!lockers[i].open || (selected >= 0 && lockers[selected].open && i != selected)) continue;
      lockers[i].open = false;
      changed = true;
      Serial.printf("<<< ปิดตู้ %s\n", lockers[i].number);
      selected = -1;
      typed = "";
      show("Door closed", "Thank you");
      return;
    }
    home();
  } else if (selected < 0) {
    show("Select locker", "A=T1 B=T2 C=T3");
  } else if (key == '#') {
    if (typed.length() > 0 && typed.length() < 4) {
      show("PIN is 4-6 digits", "Try again");
    } else {
      Press p = {selected, ""};
      strlcpy(p.pin, typed.c_str(), sizeof p.pin);
      xQueueSend(presses, &p, 0);
      show(lockers[selected].number, "Checking...");
    }
    typed = "";
  } else if (typed.length() < 6) {
    typed += key;
    char stars[17] = "PIN: ";
    for (unsigned i = 0; i < typed.length(); i++) strlcat(stars, "*", sizeof stars);
    show(lockers[selected].number, stars);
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

// เสียงแบบสั้นๆ ไม่ใช้ tone() เพราะแย่งตัวจับเวลากับเซอร์โว
void buzz() {
  for (int i = 0; i < 40; i++) {
    digitalWrite(PIN_BUZZER, i % 2);
    delayMicroseconds(500);
  }
  digitalWrite(PIN_BUZZER, LOW);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  mutex = xSemaphoreCreateMutex();
  presses = xQueueCreate(4, sizeof(Press));
  lcd.init();
  lcd.backlight();
  for (Locker &l : lockers) {
    pinMode(l.itemPin, INPUT_PULLUP);
    l.item = digitalRead(l.itemPin) == HIGH;
    l.door.setPeriodHertz(50);
    l.door.attach(l.servoPin, 500, 2400);
    l.door.write(CLOSED_ANGLE);
  }
  lights.begin();
  lights.show();
  xTaskCreatePinnedToCore(network, "network", 20480, nullptr, 1, nullptr, 0);
}

void loop() {
  static unsigned long lastBeep = 0;
  char key = keypad.getKey();
  if (key) press(key);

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
    int angle = l.open ? OPEN_ANGLE : CLOSED_ANGLE;
    if (l.door.read() != angle) l.door.write(angle);
    if (!strcmp(l.light, "alarm")) alarm = true;
    // ตู้ที่เปิดอยู่ หรือสแกนหน้าผ่านแล้วรอกดเปิด กะพริบสีขาว
    lights.setPixelColor(i, (l.open || l.ready) && blink ? lights.Color(255, 255, 255) : colorOf(l.light, blink));
  }
  if (redraw) {
    redraw = false;
    char a[17], b[17];
    snprintf(a, sizeof a, "%-16s", line1);
    snprintf(b, sizeof b, "%-16s", line2);
    lcd.setCursor(0, 0);
    lcd.print(a);
    lcd.setCursor(0, 1);
    lcd.print(b);
  }
  xSemaphoreGive(mutex);

  lights.show();
  if (alarm && blink) buzz();
  else if (beeps > 0 && millis() - lastBeep > 250) {
    lastBeep = millis();
    beeps = beeps - 1;
    buzz();
  }
  delay(15);
}
