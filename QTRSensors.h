#pragma once
#include "Arduino.h"
class QTRSensors{public: void setTypeRC(){} void setTypeAnalog(){} void setSensorPins(const uint8_t*, uint8_t){} void setEmitterPin(int){} void read(uint16_t*){} void calibrate(){} uint16_t readLineBlack(uint16_t*){return 0;}};
