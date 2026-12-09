#pragma once
#include <stdint.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef uint8_t byte; typedef bool boolean;
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define RISING 3
#define FALLING 2
#define CHANGE 1
#define A0 14
#define A1 15
#define A2 16
#define A3 17
#define A4 18
#define A5 19
#define A6 20
#define A7 21
#define LED_BUILTIN 13
#define DEC 10
#define HEX 16
#define F(x) x
#define IRAM_ATTR
#define PI 3.14159265
#define constrain(x,a,b) ((x)<(a)?(a):((x)>(b)?(b):(x)))
template<class A, class B> auto min(A a, B b)->decltype(a+b){return a<b?a:b;}
template<class A, class B> auto max(A a, B b)->decltype(a+b){return a>b?a:b;}
long map(long x,long a,long b,long c,long d);
void pinMode(int,int); void digitalWrite(int,int); int digitalRead(int); int analogRead(int); void analogWrite(int,int);
unsigned long millis(); unsigned long micros(); void delay(unsigned long); void delayMicroseconds(unsigned int);
void tone(int,unsigned int); void tone(int,unsigned int,unsigned long); void noTone(int);
unsigned long pulseIn(int,int,unsigned long=1000000UL);
int digitalPinToInterrupt(int); void attachInterrupt(int, void(*)(), int); void noInterrupts(); void interrupts();
long random(long); long random(long,long); void randomSeed(unsigned long);
class String { public: String(const char* s=""){} String(int){} String(long){} String(unsigned long){} String(float,int=2){} String(double,int=2){} String(unsigned char,int){} void toUpperCase(){} void toLowerCase(){}
  String operator+(const String&) const {return *this;} String& operator+=(const String&){return *this;} String& operator+=(char){return *this;}
  bool operator==(const String&) const {return true;} bool operator!=(const String&) const {return false;} int length() const {return 0;} const char* c_str() const {return "";}
  void trim(){} int toInt() const {return 0;} float toFloat() const {return 0;} bool startsWith(const String&) const {return false;} int indexOf(const String&) const {return 0;} int indexOf(char) const {return 0;} String substring(int,int=0) const {return *this;} };
String operator+(const char*, const String&);
class Print { public:
  template<class T> size_t print(T, int=0){return 0;} template<class T> size_t println(T, int=0){return 0;} size_t println(){return 0;}
  size_t write(uint8_t){return 0;} size_t printf(const char*, ...){return 0;} };
class Stream : public Print { public: int available(){return 0;} int read(){return 0;} int peek(){return 0;} long parseInt(){return 0;} float parseFloat(){return 0;} String readStringUntil(char){return String();} void setTimeout(long){} };
class HardwareSerial : public Stream { public: HardwareSerial(){} HardwareSerial(int,int){} void begin(unsigned long, int=0, int=-1, int=-1){} operator bool(){return true;} };
class SerialUART : public HardwareSerial { public: void setTX(int){} void setRX(int){} };
extern SerialUART Serial; extern SerialUART Serial1; extern SerialUART Serial2;
#define SERIAL_8N1 0
#define PIN_DEF(p) enum { p##0=0, p##1, p##2, p##3, p##4, p##5, p##6, p##7, p##8, p##9, p##10, p##11, p##12, p##13, p##14, p##15 };
PIN_DEF(PA) PIN_DEF(PB) PIN_DEF(PC)
