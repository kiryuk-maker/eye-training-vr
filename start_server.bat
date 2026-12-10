@echo off
chcp 65001 > nul
title EyeTrainingVR server
cd /d "%~dp0"
python serve.py
pause
