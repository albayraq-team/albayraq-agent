#pragma once
#include "Arduino.h"
class LiquidCrystal_I2C: public Print{public: LiquidCrystal_I2C(int,int,int){} void init(){} void begin(){} void clear(){} void backlight(){} void noBacklight(){} void setCursor(int,int){}};
