# CMD-20261224-014 계측 요약 (자동 생성: scripts/entryOpt014Summarize.mjs)

## baseline630

| 보스 | 시나리오 | n | click→ready | pointerdown→ready | 선택→ready | (참고)Playwright waitFor | pd→click 간격 | 요청시작 오프셋 | 청크 다운로드 | 신규 JS 전송 | 보스청크(선택후) | 중복 | mp3(선택~클릭) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| void | immediate | 5 | 369 | 369 | 527 | 902 | 0 | 13 | 318 | 10955 | void:1 | 0 | 0 |
| void | immediateHold80 | 5 | 364 | 451 | 616 | 970 | 87 | 94 | 320 | 10955 | void:1 | 0 | 0 |
| void | wait1000 | 5 | 65 | 65 | 1211 | 174 | 0 | -865 | 267 | 10955 | void:1 | 0 | 0 |
| mirror | immediate | 5 | 356 | 356 | 515 | 441 | 0 | 14 | 296 | 9287 | mirror:1 | 0 | 0 |
| mirror | immediateHold80 | 5 | 347 | 434 | 594 | 540 | 89 | 96 | 298 | 9287 | mirror:1 | 0 | 0 |
| mirror | wait1000 | 5 | 76 | 76 | 1208 | 159 | 0 | -870 | 254 | 9287 | mirror:1 | 0 | 0 |

- rapid 구간(첫 카드 클릭~ready) 보스 청크: 

## before

| 보스 | 시나리오 | n | click→ready | pointerdown→ready | 선택→ready | (참고)Playwright waitFor | pd→click 간격 | 요청시작 오프셋 | 청크 다운로드 | 신규 JS 전송 | 보스청크(선택후) | 중복 | mp3(선택~클릭) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| chrono | immediate | 5 | 98 | 98 | 380 | 307 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait100 | 5 | 72 | 72 | 397 | 240 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait200 | 5 | 95 | 95 | 607 | 299 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait500 | 5 | 78 | 78 | 844 | 282 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait1000 | 5 | 86 | 87 | 1326 | 256 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | rapid | 5 | 84 | 84 | 293 | 279 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | reentry | 5 | 38 | 38 | — | 251 | 0 | — | — | — | chrono:1 | 0 | 0 |
| gearknight | immediate | 5 | 387 | 387 | 627 | 953 | 0 | 24 | 319 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait100 | 5 | 367 | 367 | 623 | 900 | 0 | 12 | 316 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait200 | 5 | 185 | 185 | 592 | 324 | 0 | -112 | 266 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait500 | 5 | 60 | 60 | 754 | 187 | 0 | -387 | 268 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait1000 | 5 | 81 | 81 | 1279 | 220 | 0 | -904 | 266 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | rapid | 5 | 382 | 382 | 527 | 930 | 0 | 16 | 321 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | reentry | 5 | 25 | 25 | — | 167 | 0 | — | — | — | chrono:1 gearknight:1 | 0 | 0 |
| void | immediate | 5 | 463 | 463 | 626 | 905 | 0 | 13 | 410 | 16854 | void:1 | 0 | 0 |
| void | immediateHold80 | 5 | 464 | 553 | 755 | 1013 | 89 | 100 | 409 | 16854 | void:1 | 0 | 0 |
| void | wait100 | 5 | 462 | 462 | 718 | 900 | 0 | 14 | 410 | 16854 | void:1 | 0 | 0 |
| void | wait200 | 5 | 315 | 315 | 680 | 412 | 0 | -94 | 361 | 16854 | void:1 | 0 | 0 |
| void | wait500 | 5 | 66 | 66 | 728 | 187 | 0 | -383 | 325 | 16854 | void:1 | 0 | 0 |
| void | wait1000 | 5 | 75 | 75 | 1243 | 190 | 0 | -867 | 325 | 16854 | void:1 | 0 | 0 |
| void | rapid | 5 | 469 | 469 | 600 | 925 | 0 | 15 | 410 | 16854 | void:1 | 0 | 0 |
| void | reentry | 5 | 30 | 30 | — | 156 | 0 | — | — | — | chrono:1 void:1 | 0 | 0 |
| mirror | immediate | 5 | 468 | 468 | 639 | 909 | 0 | 14 | 407 | 17845 | mirror:1 | 0 | 0 |
| mirror | immediateHold80 | 5 | 461 | 550 | 706 | 983 | 89 | 95 | 409 | 17845 | mirror:1 | 0 | 0 |
| mirror | wait100 | 5 | 469 | 469 | 709 | 888 | 0 | 15 | 407 | 17845 | mirror:1 | 0 | 0 |
| mirror | wait200 | 5 | 357 | 357 | 702 | 439 | 0 | -63 | 369 | 17845 | mirror:1 | 0 | 0 |
| mirror | wait500 | 5 | 76 | 76 | 719 | 157 | 0 | -369 | 329 | 17845 | mirror:1 | 0 | 0 |
| mirror | wait1000 | 5 | 68 | 68 | 1193 | 145 | 0 | -855 | 328 | 17845 | mirror:1 | 0 | 0 |
| mirror | rapid | 5 | 476 | 476 | 594 | 903 | 0 | 17 | 409 | 17845 | mirror:1 | 0 | 0 |
| mirror | reentry | 5 | 28 | 28 | — | 97 | 0 | — | — | — | chrono:1 mirror:1 | 0 | 0 |

- rapid 구간(첫 카드 클릭~ready) 보스 청크: chrono={"chrono":0,"gearknight":0,"void":0,"mirror":0} · gearknight={"chrono":0,"gearknight":1,"void":0,"mirror":0} · void={"chrono":0,"gearknight":0,"void":1,"mirror":0} · mirror={"chrono":0,"gearknight":0,"void":0,"mirror":1}

## afterA

| 보스 | 시나리오 | n | click→ready | pointerdown→ready | 선택→ready | (참고)Playwright waitFor | pd→click 간격 | 요청시작 오프셋 | 청크 다운로드 | 신규 JS 전송 | 보스청크(선택후) | 중복 | mp3(선택~클릭) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| chrono | immediate | 5 | 90 | 90 | 349 | 278 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait100 | 5 | 74 | 74 | 425 | 259 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait200 | 5 | 82 | 82 | 513 | 255 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait500 | 5 | 85 | 85 | 803 | 255 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | wait1000 | 5 | 83 | 83 | 1326 | 263 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | rapid | 5 | 76 | 76 | 261 | 261 | 0 | — | — | 0 | 0 | 0 | 0 |
| chrono | reentry | 5 | 24 | 24 | — | 251 | 0 | — | — | — | chrono:1 | 0 | 0 |
| gearknight | immediate | 5 | 371 | 371 | 589 | 912 | 0 | 11 | 310 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait100 | 5 | 376 | 376 | 639 | 888 | 0 | 10 | 320 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait200 | 5 | 240 | 240 | 636 | 345 | 0 | -84 | 273 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait500 | 5 | 70 | 70 | 742 | 203 | 0 | -399 | 266 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | wait1000 | 5 | 79 | 79 | 1243 | 206 | 0 | -897 | 266 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | rapid | 5 | 373 | 373 | 506 | 904 | 0 | 11 | 320 | 11512 | gearknight:1 | 0 | 0 |
| gearknight | reentry | 5 | 27 | 27 | — | 208 | 0 | — | — | — | chrono:1 gearknight:1 | 0 | 0 |
| void | immediate | 5 | 459 | 459 | 634 | 926 | 0 | 12 | 401 | 16854 | void:1 | 0 | 0 |
| void | immediateHold80 | 5 | 322 | 415 | 579 | 524 | 94 | 11 | 363 | 16854 | void:1 | 0 | 0 |
| void | wait100 | 5 | 462 | 462 | 705 | 898 | 0 | 11 | 402 | 16854 | void:1 | 0 | 0 |
| void | wait200 | 5 | 314 | 314 | 677 | 437 | 0 | -83 | 357 | 16854 | void:1 | 0 | 0 |
| void | wait500 | 5 | 72 | 72 | 726 | 173 | 0 | -368 | 324 | 16854 | void:1 | 0 | 0 |
| void | wait1000 | 5 | 69 | 69 | 1208 | 167 | 0 | -875 | 328 | 16854 | void:1 | 0 | 0 |
| void | rapid | 5 | 455 | 455 | 573 | 890 | 0 | 10 | 410 | 16854 | void:1 | 0 | 0 |
| void | reentry | 5 | 27 | 27 | — | 140 | 0 | — | — | — | chrono:1 void:1 | 0 | 0 |
| mirror | immediate | 5 | 472 | 472 | 630 | 908 | 0 | 11 | 409 | 17844 | mirror:1 | 0 | 0 |
| mirror | immediateHold80 | 5 | 326 | 421 | 562 | 507 | 93 | 11 | 363 | 17844 | mirror:1 | 0 | 0 |
| mirror | wait100 | 5 | 462 | 462 | 711 | 888 | 0 | 11 | 404 | 17844 | mirror:1 | 0 | 0 |
| mirror | wait200 | 5 | 363 | 363 | 672 | 870 | 0 | -60 | 372 | 17844 | mirror:1 | 0 | 0 |
| mirror | wait500 | 5 | 72 | 72 | 685 | 141 | 0 | -363 | 328 | 17844 | mirror:1 | 0 | 0 |
| mirror | wait1000 | 5 | 74 | 74 | 1233 | 153 | 0 | -876 | 327 | 17844 | mirror:1 | 0 | 0 |
| mirror | rapid | 5 | 459 | 459 | 565 | 889 | 0 | 9 | 410 | 17844 | mirror:1 | 0 | 0 |
| mirror | reentry | 5 | 29 | 29 | — | 102 | 0 | — | — | — | chrono:1 mirror:1 | 0 | 0 |

- rapid 구간(첫 카드 클릭~ready) 보스 청크: chrono={"chrono":0,"gearknight":0,"void":0,"mirror":0} · gearknight={"chrono":0,"gearknight":1,"void":0,"mirror":0} · void={"chrono":0,"gearknight":0,"void":1,"mirror":0} · mirror={"chrono":0,"gearknight":0,"void":0,"mirror":1}

