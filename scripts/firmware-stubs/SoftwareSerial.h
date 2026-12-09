#pragma once
#include "Arduino.h"
class SoftwareSerial: public Stream{public: SoftwareSerial(int,int){} void begin(long){} void listen(){} };
