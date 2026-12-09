#pragma once
#include "Arduino.h"
#define makeKeymap(x) ((char*)x)
class Keypad{public: Keypad(char*, unsigned char*, unsigned char*, int,int){} char getKey(){return 0;}};
