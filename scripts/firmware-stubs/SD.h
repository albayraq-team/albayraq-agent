#pragma once
#include "Arduino.h"
#define FILE_WRITE 1
class File: public Print{public: operator bool(){return true;} void close(){} }; class SDClass{public: bool begin(int=0){return true;} File open(const char*, int=0){return File();}}; extern SDClass SD;
