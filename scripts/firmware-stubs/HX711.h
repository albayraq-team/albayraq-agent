#pragma once
#include "Arduino.h"
class HX711{public: void begin(int,int){} void set_scale(float=1){} void tare(int=10){} float get_units(int=1){return 0;} bool is_ready(){return true;}};
