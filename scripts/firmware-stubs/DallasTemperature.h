#pragma once
#include "Arduino.h"
class DallasTemperature{public: DallasTemperature(OneWire*){} void begin(){} void requestTemperatures(){} float getTempCByIndex(int){return 0;}};
