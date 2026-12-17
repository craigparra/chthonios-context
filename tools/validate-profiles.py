#!/usr/bin/env python3
"""Validate local bounded graph profiles against the version 1 contract."""

import argparse
import json
from pathlib import Path
import sys

from jsonschema import Draft202012Validator
import yaml
from yaml.constructor import ConstructorError


PROFILES = Path(__file__).resolve().parents[1] / "profiles"


class ProfileLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        mapping = {}
        for key_node, value_node in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str):
                raise ConstructorError(None, None, "expected a string field name", key_node.start_mark)
            if key in mapping:
                raise ConstructorError(None, None, f"duplicate field {key!r}", key_node.start_mark)
            mapping[key] = self.construct_object(value_node, deep=deep)
        return mapping


def field_path(parts):
    path = ""
    for part in parts:
        if isinstance(part, int):
            path += f"[{part}]"
        else:
            path += f".{part}" if path else part
    return path or "$"


def issues(validator, profile):
    errors = list(validator.iter_errors(profile))
    if errors:
        for error in errors:
            yield field_path(error.absolute_path), error.message
        return

    predicates = set()
    for index, rule in enumerate(profile["links"]):
        predicate = rule["predicate"]
        key = (
            predicate["apiVersion"],
            predicate["kind"].casefold(),
            predicate["namespace"],
            predicate["name"].casefold(),
        )
        if key in predicates:
            yield f"links[{index}].predicate", "duplicate predicate rule"
        predicates.add(key)
        if "maximum" in rule and rule["maximum"] < rule["minimum"]:
            yield f"links[{index}].maximum", "must be greater than or equal to minimum"


def validate(validator, source, stream):
    try:
        profile = yaml.load(stream, Loader=ProfileLoader)
    except yaml.YAMLError as error:
        print(f"{source}: {error}", file=sys.stderr)
        return False

    errors = list(issues(validator, profile))
    for field, message in errors:
        print(f"{source}: {field}: {message}", file=sys.stderr)
    if errors:
        return False
    print(f"{source}: valid")
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", choices=["-"], help="read one profile from stdin")
    args = parser.parse_args()

    schema = json.loads((PROFILES / "profile.schema.json").read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    if args.source == "-":
        return 0 if validate(validator, "<stdin>", sys.stdin) else 1

    files = sorted((PROFILES / "v1").glob("*.yaml"))
    if not files:
        print("profiles/v1/*.yaml: no profile files found", file=sys.stderr)
        return 1
    valid = True
    for file in files:
        source = f"profiles/v1/{file.name}"
        try:
            with file.open(encoding="utf-8") as stream:
                valid = validate(validator, source, stream) and valid
        except (OSError, UnicodeError) as error:
            print(f"{source}: {error}", file=sys.stderr)
            valid = False
    return 0 if valid else 1


if __name__ == "__main__":
    sys.exit(main())
