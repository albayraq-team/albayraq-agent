#pragma once
#include "Arduino.h"
class TM1637Display{public: TM1637Display(int,int){} void setBrightness(int){} void showNumberDec(int,bool=false,int=4,int=0){} void showNumberDecEx(int,int,bool=false,int=4,int=0){} void clear(){}};
