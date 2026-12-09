#pragma once
#include "Arduino.h"
struct IRData{unsigned command;}; class IRrecv{public: void begin(int,bool=false){} bool decode(){return false;} void resume(){} IRData decodedIRData;}; extern IRrecv IrReceiver;
#define ENABLE_LED_FEEDBACK true
