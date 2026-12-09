#pragma once
#include "Arduino.h"
struct sensors_event_t{float temperature; float relative_humidity;};
class Adafruit_AHTX0{public: bool begin(){return true;} void getEvent(sensors_event_t*, sensors_event_t*){}};
