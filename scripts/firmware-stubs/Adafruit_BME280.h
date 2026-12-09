#pragma once
#include "Arduino.h"
class Adafruit_BME280{public: bool begin(int=0x77){return true;} float readTemperature(){return 0;} float readHumidity(){return 0;} float readPressure(){return 0;}};
