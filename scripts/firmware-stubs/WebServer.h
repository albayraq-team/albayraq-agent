#pragma once
#include "Arduino.h"
#include <functional>
class WebServer{public: WebServer(int){} void on(const char*, std::function<void()>){} void on(const String&, std::function<void()>){} void begin(){} void handleClient(){} void send(int,const char*,const String&){} void send(int,const char*,const char*){} void send(int){} void sendHeader(const char*,const char*){} String arg(const char*){return String();} bool hasArg(const char*){return false;}};
