#pragma once
#include "Arduino.h"
class DFRobotDFPlayerMini{public: bool begin(Stream&, bool=true, bool=true){return true;} void volume(int){} void play(int=1){} void next(){} void pause(){} void start(){} void loop(int){}};
