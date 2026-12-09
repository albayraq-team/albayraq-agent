#pragma once
#include "Arduino.h"
class Adafruit_SHT31{public: bool begin(int=0x44){return true;} float readTemperature(){return 0;} float readHumidity(){return 0;}};
