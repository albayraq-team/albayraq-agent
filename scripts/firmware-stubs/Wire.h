#pragma once
#include "Arduino.h"
class TwoWire{public: void begin(int=-1,int=-1){} void setClock(long){} void beginTransmission(int){} int endTransmission(){return 0;}}; extern TwoWire Wire;
