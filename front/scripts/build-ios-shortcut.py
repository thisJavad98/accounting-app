#!/usr/bin/env python3
"""Build the unsigned Dakhl SMS iPhone Shortcut.

Message Automation passes the incoming SMS as Shortcut input. Version 1.3 keeps
that text on the device, copies a completed deposit, withdrawal, or balance
notice, and opens Home Screen Dakhl. iOS still requires a tap before the app
can read the clipboard.
"""

from __future__ import annotations

import argparse
import plistlib
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "shortcuts" / "Dakhl-SMS.shortcut"
PWA_OPEN_URL = "webapp://accounting-app-lemon-nine.vercel.app/app"
EXCLUSION = (
    r"(?i)رمز[\s‌]*(?:پویا|یک[\s‌]*بار[\s‌]*مصرف|دوم|خرید)|کد[\s‌]*(?:ت[اأ]یید|ورود|فعال[\s‌]*سازی|احراز)|ناموفق|ت[اأ]یید نشد|انجام نشد|قرعه[\s‌]*کشی|جشنواره|تخفیف|سررسید|یادآوری|\b(?:otp|verification code|security code|failed|declined|unsuccessful|promotion|special offer|scheduled|pending)\b"
)
FINANCIAL = (
    r"(?i)برداشت|و[اآ]ر[یي]ز|خرید|پرداخت|دریافت|مانده|موجود[یي]|قابل برداشت|انتقال|کارت[\s‌]*به[\s‌]*کارت|کارمزد|استرداد|برگشت وجه|قسط|تسهیلات|کسر|پرید|کم شد|نشست|اضافه شد|سود|حقوق|مبلغ|تراکنش|\b(?:withdrawal|debit(?:ed)?|credit(?:ed)?|deposit|purchase|payment|balance|transfer|refund|salary|fee)\b"
)
MONEY = (
    r"(?i)[0-9۰-۹٠-٩](?:[0-9۰-۹٠-٩.,،٬٫ ]{0,26}[0-9۰-۹٠-٩])?[+−-]?[ \t]*(?:ر[یي]ال|تومان|IRR\b|IRT\b|rials?\b|tomans?\b)|(?:مبلغ|برداشت|و[اآ]ر[یي]ز|مانده|موجود[یي]|amount|withdrawal|deposit|balance)[ \t]*[:：]?[ \t]*[+−-]?[0-9۰-۹٠-٩](?:[.,،٬٫ ]?[0-9۰-۹٠-٩]){2,12}(?![0-9۰-۹٠-٩])"
)


def uid() -> str:
    return str(uuid.uuid4()).upper()


def token(output_uuid: str, name: str) -> dict:
    return {
        "Value": {"OutputUUID": output_uuid, "Type": "ActionOutput", "OutputName": name},
        "WFSerializationType": "WFTextTokenAttachment",
    }


def token_string(output_uuid: str, name: str) -> dict:
    return {
        "Value": {
            "string": "￼",
            "attachmentsByRange": {"{0, 1}": {"OutputUUID": output_uuid, "Type": "ActionOutput", "OutputName": name}},
        },
        "WFSerializationType": "WFTextTokenString",
    }


def action(identifier: str, params: dict) -> dict:
    return {"WFWorkflowActionIdentifier": identifier, "WFWorkflowActionParameters": params}


def iff(group: str, variable: dict, condition: int, number: int | None = None) -> dict:
    params = {
        "GroupingIdentifier": group,
        "WFControlFlowMode": 0,
        "WFCondition": condition,
        "WFInput": {"Type": "Variable", "Variable": variable},
    }
    if number is not None:
        params["WFNumberValue"] = number
    return action("is.workflow.actions.conditional", params)


def end_if(group: str) -> dict:
    return action(
        "is.workflow.actions.conditional",
        {"GroupingIdentifier": group, "WFControlFlowMode": 2, "UUID": group, "CustomOutputName": ""},
    )


def stop() -> list[dict]:
    return [action("is.workflow.actions.exit", {}), action("is.workflow.actions.nothing", {})]


def match(pattern: str, name: str, source_uuid: str) -> tuple[dict, str]:
    output = uid()
    return (
        action(
            "is.workflow.actions.text.match",
            {
                "UUID": output,
                "CustomOutputName": name,
                "WFMatchTextPattern": pattern,
                "text": token_string(source_uuid, "message"),
            },
        ),
        output,
    )


def build() -> dict:
    message_id = uid()
    length_id = uid()
    now_id = uid()
    expire_id = uid()
    empty_group, length_group, exclude_group, financial_group, money_group = uid(), uid(), uid(), uid(), uid()
    message = token(message_id, "message")

    exclude_action, exclude_id = match(EXCLUSION, "excluded", message_id)
    financial_action, financial_id = match(FINANCIAL, "financial", message_id)
    money_action, money_id = match(MONEY, "amount", message_id)

    actions = [
        action(
            "is.workflow.actions.detect.text",
            {
                "UUID": message_id,
                "CustomOutputName": "message",
                "WFInput": {
                    "Value": {"Type": "ExtensionInput"},
                    "WFSerializationType": "WFTextTokenAttachment",
                },
            },
        ),
        iff(empty_group, message, 101),
        *stop(),
        end_if(empty_group),
        action("is.workflow.actions.nothing", {}),
        action(
            "is.workflow.actions.count",
            {"UUID": length_id, "CustomOutputName": "length", "Input": message, "WFCountType": "Characters"},
        ),
        iff(length_group, token(length_id, "length"), 2, 24000),
        *stop(),
        end_if(length_group),
        action("is.workflow.actions.nothing", {}),
        exclude_action,
        iff(exclude_group, token(exclude_id, "excluded"), 100),
        *stop(),
        end_if(exclude_group),
        action("is.workflow.actions.nothing", {}),
        financial_action,
        iff(financial_group, token(financial_id, "financial"), 101),
        *stop(),
        end_if(financial_group),
        action("is.workflow.actions.nothing", {}),
        money_action,
        iff(money_group, token(money_id, "amount"), 101),
        *stop(),
        end_if(money_group),
        action("is.workflow.actions.nothing", {}),
        action(
            "is.workflow.actions.date",
            {"UUID": now_id, "CustomOutputName": "now", "WFDateActionMode": "Current Date"},
        ),
        action(
            "is.workflow.actions.adjustdate",
            {
                "UUID": expire_id,
                "CustomOutputName": "expiration",
                "WFAdjustOperation": "Add",
                "WFDuration": {
                    "Value": {"Unit": "min", "Magnitude": "2"},
                    "WFSerializationType": "WFQuantityFieldValue",
                },
                "WFDate": token_string(now_id, "now"),
            },
        ),
        action(
            "is.workflow.actions.setclipboard",
            {
                "WFInput": {
                    "Value": {"OutputUUID": message_id, "Type": "ActionOutput", "OutputName": "message"},
                    "WFSerializationType": "WFTextTokenAttachment",
                },
                "WFLocalOnly": True,
                "WFExpirationDate": token_string(expire_id, "expiration"),
            },
        ),
        action(
            "is.workflow.actions.openurl",
            {"Show-WFInput": True, "WFInput": PWA_OPEN_URL},
        ),
    ]

    return {
        "WFQuickActionSurfaces": [],
        "WFWorkflowActions": actions,
        "WFWorkflowClientVersion": "5206.0.6.501",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 61440, "WFWorkflowIconStartColor": 4271458815},
        "WFWorkflowImportQuestions": [],
        "WFWorkflowInputContentItemClasses": ["WFStringContentItem"],
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowNoInputBehavior": {
            "Name": "WFWorkflowNoInputBehaviorAskForInput",
            "Parameters": {"ItemClass": "WFStringContentItem"},
        },
        "WFWorkflowOutputContentItemClasses": [],
        "WFWorkflowTypes": ["Watch", "ActionExtension", "WFWorkflowTypeShowInSearch"],
    }


def inspect(path: Path) -> None:
    data = plistlib.loads(path.read_bytes())
    blob = plistlib.dumps(data, fmt=plistlib.FMT_XML).decode()
    if PWA_OPEN_URL not in blob:
        raise SystemExit("shortcut is missing the Home Screen open URL")
    if "sms-import" in blob or "?sms=" in blob:
        raise SystemExit("shortcut still opens the Safari import URL or puts SMS in a URL")
    for pattern in (EXCLUSION, FINANCIAL, MONEY):
        if pattern not in blob:
            raise SystemExit("shortcut is missing a screening pattern")
    urls = [a["WFWorkflowActionParameters"].get("WFInput") for a in data["WFWorkflowActions"] if a["WFWorkflowActionIdentifier"] == "is.workflow.actions.openurl"]
    if urls != [PWA_OPEN_URL]:
        raise SystemExit(f"unexpected open URLs: {urls}")
    clipboard = next(a for a in data["WFWorkflowActions"] if a["WFWorkflowActionIdentifier"] == "is.workflow.actions.setclipboard")
    if clipboard["WFWorkflowActionParameters"].get("WFLocalOnly") is not True:
        raise SystemExit("clipboard copy is not local-only")
    print(f"ok {path} actions={len(data['WFWorkflowActions'])}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    if not args.check:
        OUTPUT.write_bytes(plistlib.dumps(build(), fmt=plistlib.FMT_BINARY))
    inspect(OUTPUT)


if __name__ == "__main__":
    main()
