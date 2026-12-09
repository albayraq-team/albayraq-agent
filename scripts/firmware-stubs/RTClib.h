#pragma once
#include "Arduino.h"
struct DateTime{ DateTime(const char*,const char*){} DateTime(long=0){} int hour() const{return 0;} int minute() const{return 0;} int second() const{return 0;} int day() const{return 0;} int month() const{return 0;} int year() const{return 0;} int dayOfTheWeek() const{return 0;} long unixtime() const{return 0;} };
class RTC_DS3231{public: bool begin(){return true;} bool lostPower(){return false;} void adjust(const DateTime&){} DateTime now(){return DateTime();}};
