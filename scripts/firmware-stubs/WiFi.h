#pragma once
#include "Arduino.h"
struct IPAddress{ operator String() const {return String();} String toString() const {return String();}}; inline String operator+(const String& s, const IPAddress&){return s;}
#define WL_CONNECTED 3
#define WIFI_STA 1
#define WIFI_AP 2
class WiFiClass{public: int begin(const char*,const char*){return 0;} int status(){return 3;} IPAddress localIP(){return IPAddress();} IPAddress softAPIP(){return IPAddress();} bool softAP(const char*,const char* =0){return true;} void mode(int){} }; extern WiFiClass WiFi;
