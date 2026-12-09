#pragma once
#include "Arduino.h"
class Adafruit_INA219{public: bool begin(){return true;} float getBusVoltage_V(){return 0;} float getCurrent_mA(){return 0;} float getPower_mW(){return 0;} float getShuntVoltage_mV(){return 0;}};
