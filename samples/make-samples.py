#!/usr/bin/env python3
"""生成示例项目（samples/projects/*.mcp）：旧程序 ProjectDocument 的格式，设备全用模拟模式能跑的驱动。
界面开发、演示用。拷到 Runtime 的 Projects 文件夹里就能在「我的项目」里看到。"""
import json, os, uuid

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "projects")

def dev(id, type, name, x, y, w=140, h=120):
    return {"DeviceId": id, "DeviceName": name, "DeviceType": type, "X": x, "Y": y, "Width": w, "Height": h, "Parameters": {}}

def pipe(id, x, y, length, rot=0, kind="Straight", **kw):
    p = {"PipeId": id, "PipeType": kind, "X": x, "Y": y, "PipeWidth": 10, "RotationAngle": rot, "PipeLength": length}
    p.update(kw)
    return p

def cmd(id, name, device, command, params=None, **exec):
    return {"NodeId": id, "DisplayName": name, "CommandType": "DeviceCommand", "DeviceCommandName": command, "BoundDeviceId": device,
            "ParameterOverrides": params or {}, "Children": [], "ExecutionProperties": exec}

def logic(id, name, type, props, children=(), **exec):
    return {"NodeId": id, "DisplayName": name, "CommandType": "LogicCommand", "LogicCommandType": type,
            "LogicCommandProperties": props, "Children": list(children), "ExecutionProperties": exec}

def wait(id, name, seconds, unit="Seconds", **exec):
    return logic(id, name, "Wait", {"WaitTime": seconds, "TimeUnit": unit, "ConditionLeftVariable": "", "Description": name}, **exec)

def project(name, devices, names, pipes, nodes, flow_name):
    return {
        "Id": str(uuid.uuid5(uuid.NAMESPACE_URL, "maxchemic-sample/" + name)), "Name": name, "Description": "示例项目",
        "Version": "1.0", "ProjectType": "MaxChemical",
        "CanvasDesign": {"Name": "画布设计", "Devices": devices, "Pipes": pipes, "DeviceDisplayNames": names, "CanvasWidth": 1200, "CanvasHeight": 520},
        "FlowDesign": {"Id": str(uuid.uuid5(uuid.NAMESPACE_URL, "maxchemic-sample-flow/" + name)), "Name": flow_name, "CommandNodes": nodes},
    }

def write(file, doc):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, file), "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print("->", file)

# 1. 升温后连续反应：进料 → 柱塞泵 → 碳化硅反应器 → 管式高温炉，模拟反应器给读数
devices = [
    dev("feed1", "TwoLiquidOneGasFeedSystem_ModbusRTU", "两液一气进料系统", 40, 160),
    dev("pump1", "JingRuiPump_ModbusRTU", "精睿柱塞泵", 300, 170, 120, 100),
    dev("sic1", "SiliconCarbideChip_ModbusRTU", "碳化硅微反应器", 540, 150, 160, 140),
    dev("furnace1", "HighTempFurnace_ModbusRTU", "管式高温炉", 820, 160, 160, 120),
    dev("reactor1", "SimulatedProcessDevice", "模拟反应器", 540, 360, 160, 120),
]
names = {"feed1": "两液一气进料系统#1", "pump1": "精睿柱塞泵#1", "sic1": "碳化硅微反应器#1", "furnace1": "管式高温炉#1", "reactor1": "模拟反应器#1"}
pipes = [pipe("p1", 180, 215, 120), pipe("p2", 420, 215, 120), pipe("p3", 700, 215, 120), pipe("p4", 615, 290, 70, rot=90)]
nodes = [
    cmd("n1", "设流速", "reactor1", "设置流量", {"TargetFlow": "2"}),
    logic("n2", "两路同时", "Parallel", {"WaitStrategy": "WaitAll", "MaxParallelCount": 2}, [
        cmd("n3", "升温到 280 ℃", "reactor1", "设置温度", {"TargetTemperature": "280"}, BranchIndex=0),
        cmd("n4", "设背压", "reactor1", "设置氢气流量", {"TargetH2Flow": "50"}, BranchIndex=1),
    ]),
    wait("n5", "等待", 10),
    logic("n6", "重复 3 次", "Loop", {"LoopType": "FixedCount", "LoopCount": "3", "WaitTime": 0}, [
        cmd("n7", "读温度", "reactor1", "获取温度数据", LoopChildIndex=0),
        logic("n8", "记一笔", "SetVariable", {"VariableName": "${T1}", "VariableValue": "模拟反应器#1.获取温度数据.Temperature", "VariableType": "Number"}, LoopChildIndex=1),
        logic("n9", "如果 T1 > 80 ℃", "If", {"LeftOperand": "$T1", "Operator": "GreaterThan", "RightOperand": "80"}, [
            cmd("n10", "流速减 0.2", "reactor1", "设置流量", {"TargetFlow": "1.8"}, BranchType="True"),
        ], LoopChildIndex=2),
        wait("n11", "稳一会儿", 5, LoopChildIndex=3),
    ]),
    cmd("n12", "停", "reactor1", "停止"),
    logic("n13", "结束", "End", {}),
]
write("升温后连续反应.mcp", project("升温后连续反应", devices, names, pipes, nodes, "升温后连续反应"))

# 2. 两段加氢：一台模拟反应器，等温度条件满足后请人确认
devices = [dev("reactor1", "SimulatedProcessDevice", "模拟反应器", 420, 160, 180, 140), dev("stirrer1", "MagneticStirrer_ModbusRTU", "磁力搅拌器", 140, 180, 140, 110)]
names = {"reactor1": "模拟反应器#1", "stirrer1": "磁力搅拌器#1"}
nodes = [
    cmd("a1", "升温到 120 ℃", "reactor1", "设置温度", {"TargetTemperature": "120"}),
    cmd("a2", "读温度", "reactor1", "获取温度数据"),
    logic("a3", "记温度", "SetVariable", {"VariableName": "${T}", "VariableValue": "模拟反应器#1.获取温度数据.Temperature", "VariableType": "Number"}),
    logic("a4", "等温度到了再继续", "Wait", {"ConditionLeftVariable": "$T", "ConditionOperator": "GreaterThan", "ConditionRightValue": "0", "IsInfiniteTimeout": True, "CheckIntervalSeconds": 1}),
    wait("a5", "保温", 2, "Minutes"),
    cmd("a6", "停", "reactor1", "停止"),
]
write("两段加氢.mcp", project("两段加氢", devices, names, [pipe("q1", 280, 230, 140)], nodes, "两段加氢"))
