#pragma once
#include "Arduino.h"
struct Uid{unsigned char size; unsigned char uidByte[10];}; class MFRC522{public: MFRC522(int,int){} void PCD_Init(){} bool PICC_IsNewCardPresent(){return false;} bool PICC_ReadCardSerial(){return false;} void PICC_HaltA(){} Uid uid;};
