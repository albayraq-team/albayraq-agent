#pragma once
#include "Arduino.h"
struct TGLoc{bool isValid(){return false;} bool isUpdated(){return false;} double lat(){return 0;} double lng(){return 0;}}; struct TGVal{double kmph(){return 0;} unsigned value(){return 0;} bool isValid(){return false;}}; class TinyGPSPlus{public: bool encode(char){return false;} TGLoc location; TGVal speed; TGVal satellites; };
