#pragma once
#include "Arduino.h"
#include "Adafruit_GFX.h"
#include "Wire.h"
#define SSD1306_SWITCHCAPVCC 2
#define SSD1306_WHITE 1
#define WHITE 1
class Adafruit_SSD1306: public Adafruit_GFX{public: Adafruit_SSD1306(int,int,TwoWire*,int){} bool begin(int,int=0x3C){return true;} void clearDisplay(){} void display(){}};
