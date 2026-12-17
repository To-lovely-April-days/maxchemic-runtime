# 通信方式里的 MQTT（经网关上云）

有些设备不接这台电脑的串口，而是接在一个网关上，网关把读数发到 MQTT 服务（阿里云微消息队列 MQTT 版）。
这种接法做成了「通信方式」里的一种：**设备还是原来那种设备**（微型反应釜还是微型反应釜），指令、流程、画布都不变，只是在「连接设置 → 怎么连」里选「MQTT（经网关）」，再填网关上这台设备的编号。

Runtime 是**订阅方**之一：同一台设备可以有好几个订阅方（手机 APP、别的 Runtime），大家看到的是同一份数。别人改了设定值，网关会把新值报上来，这里读到的就是新值，不报警。

## 怎么做到驱动不用改

驱动照旧读写寄存器（发 Modbus RTU 帧）。通信方式是 MQTT 时，底下的字节通道换成一层翻译，照这种设备的 **MQTT 说明文件**（微型反应釜那份叫 `HT2000_Full_Config.json`，以后别的设备也是这个格式）：

| 驱动做的 | 变成 |
|---|---|
| 读寄存器（03 / 04） | 拿网关最近报上来的数，按文件的寄存器表 `modbus.registerMap`（哪个寄存器是哪个读数、乘多少）拼回寄存器里的数 |
| 写寄存器（06 / 10） | 在写入表 `modbus.writeMap` 里找到是哪条指令、哪个参数，照 `serviceCommands` 发到 MQTT 上，等网关回执 |

- 回执回 `"0"` 才算做成；回 `"1"` 或者 10 秒没回，这一步算失败（流程里就是这一步出错）。回执主题所有订阅方都收得到，只认自己发的 `commandId`。
- 超出文件里写的范围的值**不发出去**。
- 一条指令带好几个值的（八段程序温度一次全发）：驱动只改一段，别的几段用网关最近报的值。
- 文件里没有的寄存器读不了、写不了，**会说是哪个寄存器**，不拿 0 充数。
- **微型反应釜的寄存器不看说明文件里的地址。** 实机上网关换过控制器，新的说明文件（`HighPreactor_ModbusRTU.json`）里寄存器地址全换了、改成浮点，指令也合并过（十段温度和时间合成一条 `setProgram`），而驱动发的还是它自己那套地址。所以这种驱动带一张自己的寄存器表（`MqttDriverMaps`）：寄存器 → 读数的名字和换算；说明文件只出名字、范围和指令（哪条指令改哪个读数）。网关报的读数放在 `data` 里或 `params` 里都认，名字不分大小写。
- 网关没报的值（新文件的寄存器表里没有「转换拟合阈值」）：「获取可视化界面参数」只空那一项，别的照常给，日志里说一次；单独读那一个值的命令会说网关没报。
- 读数是网关按自己的节奏报的（文件里写的是 5 秒一次、变了就报），不是每秒现读。
- 在不在线：MQTT 服务连着、网关没在 `online` 主题说离线、`modbus.offlineTimeoutMs`（默认 90 秒）之内收到过消息。不在线时读不出来，读数变成「没更新」。
- 网关在 `alarm` 主题报的报警进报警列表（`error` 级是紧急，别的是警告）；文件里标成「正常」的那个类型来了算恢复。
- 设备设成模拟时和别的通信方式一样走驱动自己的模拟，不碰 MQTT。

## 说明文件放哪

Runtime 程序目录的 `MqttDevices` 文件夹（`appsettings.json` 的 `Devices:MqttModelPath` 可以改）。
**文件名 = 驱动的类型名**，微型反应釜是 `HighPreactor_ModbusRTU.json`（或者在文件的 `meta` 里写 `"driver": "HighPreactor_ModbusRTU"`，文件名就随意）。Runtime 启动时读。

**文件里有 MQTT 服务的密钥，不进 git**（`.gitignore` 里写了）；每台电脑自己放一份。
没放文件时「MQTT（经网关）」是灰的，旁边写着要放哪个文件到哪。读不了、对不上驱动的文件列在「没加载上的插件」里。

## MQTT 连接

同一个服务只连一条，几台设备共用；断了自己重连（5 秒起，最长 1 分钟）。
阿里云的登录：客户端 ID = `{groupId}@@@{clientIdPrefix}-{这台 Runtime 的名字}`，用户名 `Signature|{accessKey}|{instanceId}`，密码 = Base64(HMAC-SHA1(客户端 ID, secretKey))。
**客户端 ID 不能和别的订阅方一样**（一样会互相踢下线）。「这台 Runtime 的名字」默认按电脑名算一个，`Devices:MqttClientName` 可以自己定。

## 微型反应釜：哪些指令经 MQTT 通

照现在这份说明文件，驱动的 46 条指令里：

- **通**：读釜温、炉温、压力、搅拌速度、设定温度、各上限、拟合阈值、升温斜率、已运行时间、当前段数据、SP1–8、ST1–8、控制模式、可视化界面参数；设设定温度、搅拌速度、釜温 / 炉温 / 压力上限、拟合阈值、升温斜率、SP1–8、ST1–8、搅拌启停、加热开关。
- **不通**（文件里没有对应的寄存器或指令，会直接报出来）：
  - 「获取实时设定值」：驱动读 0x01F8 起两个寄存器，文件里只有 0x01F8 一个。
  - 「设定运行时间」：驱动写 0x0104，文件里写的是 0x0105。
  - 「设置当前段运行时间」：驱动写 0x01F6，写入表里没有。
  - 「设置当前运行段」：写入表里有 `setRunningSection`，但指令清单 `serviceCommands` 里没有它。

  这几处是驱动和说明文件对不上，哪边对要问做网关的人；改文件就能通，不用改程序。

## 给别的设备加 MQTT

1. 驱动的构造函数里，加完「通信方式」以后调一句 `DeviceParameterOptions.AddMqtt(Parameters);`（通信方式里多一个 Mqtt，多一项「MQTT设备编号」）。
2. 把这种设备的说明文件按驱动类型名命名，放进 `MqttDevices`。

驱动要是按 Modbus RTU 帧收发、走基类的字节通道（`OpenSerialAsync` / `CreateTransportAsync`），别的不用动。

## 没有真设备时在本机试

`tests/MaxChemical.Runtime.Tests` 里有一条平时不做事的测试，设了环境变量就在本机起一个 MQTT 服务加一个假网关：

```
MC_FAKE_GATEWAY_PORT=18830 MC_FAKE_GATEWAY_DEVICE=GW001 MC_FAKE_GATEWAY_SECONDS=600 dotnet test tests/MaxChemical.Runtime.Tests --filter 本机假网关
```

再把说明文件里的 `mqtt.broker` 改成 `127.0.0.1`、`port` 改成 `18830`，设备的通信方式选 MQTT、MQTT设备编号填 `GW001`。

## 还没在真设备上验过的

- 真连阿里云没试过（没有拿到可以测的设备编号和许可）。签名算法照阿里云文档写的，和 Python 另算的结果对过；本机起 MQTT 服务试过带签名登录、订阅、发布，也用真的 Runtime 连本机假网关把读数和指令走通过。
- 说明文件里的示例消息和 `serviceCommands` 有几处对不上（示例里的参数名 `targetSpeed` / `TargetTemperature`、`stopStir` 指令）。Runtime 照 `serviceCommands` 和 `writeMap` 发。
- 网关对超范围的值、对没见过的指令实际怎么回，不知道。
- 「紧急停机」「远程重启设备」这两条 MQTT 指令驱动里没有对应的命令，现在发不了。

## 代码在哪

- `src/Devices/MaxChemical.Core`：`CommunicationMode.Mqtt`、`IMqttDeviceGateway`。
- `src/Devices/DevicePlugins/Devices`：`Device.Connection.cs`（连接 / 检查 / 断开里的 MQTT 分支）、`Device.cs`（`CreateTransportAsync`）、`DeviceParameterOptions.AddMqtt`。
- `src/MaxChemical.Runtime.Core/Mqtt/`：`MqttProductModel`（读文件）、`MqttLink`（真连接 / 内存连接）、`MqttGateway`（每台设备的订阅和发指令、Modbus 帧翻译）。
- 说明文件的加载：`DevicePluginCatalog.LoadMqttModels`。报警：`AlarmService.OnDeviceReported`。
- 测试：`tests/MaxChemical.Devices.Tests/MqttModeTests.cs`（真的微型反应釜驱动走 MQTT）、`tests/MaxChemical.Runtime.Tests/Mqtt/`（说明文件是换掉了服务器和密钥的一份）。
