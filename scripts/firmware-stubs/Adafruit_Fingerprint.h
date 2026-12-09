#pragma once
#include "Arduino.h"
#define FINGERPRINT_OK 0
class Adafruit_Fingerprint{public: Adafruit_Fingerprint(Stream*){} void begin(long){} bool verifyPassword(){return true;} int getImage(){return 0;} int image2Tz(int=1){return 0;} int fingerFastSearch(){return 0;} int fingerID; int confidence;};
