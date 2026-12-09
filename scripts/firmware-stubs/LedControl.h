#pragma once
#include "Arduino.h"
class LedControl{public: LedControl(int,int,int,int=1){} void shutdown(int,bool){} void setIntensity(int,int){} void clearDisplay(int){} void setRow(int,int,uint8_t){} void setLed(int,int,int,bool){}};
