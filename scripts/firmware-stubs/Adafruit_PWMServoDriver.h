#pragma once
#include "Arduino.h"
class Adafruit_PWMServoDriver{public: Adafruit_PWMServoDriver(int=0x40){} bool begin(){return true;} void setPWMFreq(float){} void setPWM(int,int,int){} void setOscillatorFrequency(long){}};
