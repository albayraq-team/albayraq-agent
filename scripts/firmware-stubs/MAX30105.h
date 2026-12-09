#pragma once
#include "Arduino.h"
#include "Wire.h"
class MAX30105{public: bool begin(TwoWire&, long=0){return true;} bool begin(){return true;} void setup(){} void setup(int,int,int,int,int,int){} void setPulseAmplitudeRed(int){} void setPulseAmplitudeGreen(int){} long getIR(){return 0;} long getRed(){return 0;}};
#define I2C_SPEED_FAST 400000
