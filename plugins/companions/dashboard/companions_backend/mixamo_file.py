"""Tells a Mixamo animation from any other FBX file, by the names of the objects in it."""

import os
import re
import struct
from collections.abc import Iterator
from dataclasses import dataclass
from typing import BinaryIO, cast

from .uploads import RefusedFileError

BINARY_START = b"Kaydara FBX Binary"
TEXT_START = b"; FBX"
# What a binary file starts with: its magic bytes, then its version
HEADER = struct.Struct("<23xI")
# What a node starts with: where it ends, how many properties it has, their size, and its name's.
# Its numbers are wider from version 7500 on.
NARROW = struct.Struct("<IIIB")
WIDE = struct.Struct("<QQQB")
WIDE_VERSION = 7500
# What an object's properties start with: its id, then its name's size
OBJECT = struct.Struct("<cqcI")
LONGEST_NAME = 256

HIPS = re.compile(rb"mixamorig\d*:Hips")
ANIMATION = (b"AnimationStack", b"mixamo.com")
CURVE = b"AnimationCurve"
TEXT_OBJECT = re.compile(
    rb'^[ \t]*(Model|AnimationStack|AnimationCurve): \d+, ?"\w+::([^"\r\n]*)"',
    re.MULTILINE,
)
NOT_MIXAMO = (
    "This FBX is not a Mixamo animation. The only .fbx that works is one downloaded from Mixamo, whose "
    'bones are named "mixamorig" and whose animation is named "mixamo.com".'
)


@dataclass(frozen=True)
class _Node:
    kind: bytes
    properties: int
    children: int
    end: int


def is_fbx(file: BinaryIO) -> bool:
    """Whether a file is an FBX, binary or text, by how it starts."""
    _ = file.seek(0)
    return file.read(len(BINARY_START)).startswith((BINARY_START, TEXT_START))


def _nodes(
    file: BinaryIO, start: int, end: int, record: struct.Struct
) -> Iterator[_Node]:
    """The nodes that lie one after another in a part of a binary file."""
    at = start
    while True:
        _ = file.seek(at)
        head = file.read(record.size)
        if len(head) < record.size:
            raise RefusedFileError("This file is incomplete.")
        node_end, _, size, name_size = cast(
            "tuple[int, int, int, int]", record.unpack(head)
        )
        # An empty node closes the list
        if node_end == 0:
            return
        properties = at + record.size + name_size
        if node_end > end:
            raise RefusedFileError("This file is incomplete.")
        if properties + size > node_end:
            raise RefusedFileError("This file is damaged: its parts overlap.")
        yield _Node(file.read(name_size), properties, properties + size, node_end)
        at = node_end
        if at == end:
            return


def _name_of(file: BinaryIO, node: _Node) -> bytes:
    """An object's name, without the class that follows it."""
    _ = file.seek(node.properties)
    head = file.read(min(OBJECT.size + LONGEST_NAME, node.children - node.properties))
    if len(head) < OBJECT.size:
        return b""
    size = cast("int", OBJECT.unpack_from(head)[3])
    return head[OBJECT.size :][:size].split(b"\0")[0]


def _binary_objects(file: BinaryIO) -> Iterator[tuple[bytes, bytes]]:
    size = file.seek(0, os.SEEK_END)
    _ = file.seek(0)
    header = file.read(HEADER.size)
    if len(header) < HEADER.size:
        raise RefusedFileError("This file is incomplete.")
    version = cast("int", HEADER.unpack(header)[0])
    record = WIDE if version >= WIDE_VERSION else NARROW
    for node in _nodes(file, HEADER.size, size, record):
        if node.kind != b"Objects" or node.children == node.end:
            continue
        for each in _nodes(file, node.children, node.end, record):
            yield each.kind, _name_of(file, each)


def _text_objects(file: BinaryIO) -> Iterator[tuple[bytes, bytes]]:
    _ = file.seek(0)
    for found in TEXT_OBJECT.finditer(file.read()):
        yield found[1], found[2]


def check_mixamo(file: BinaryIO) -> None:
    """Raise `RefusedFileError` for an FBX file that is not an animation from Mixamo."""
    _ = file.seek(0)
    is_text = file.read(len(TEXT_START)) == TEXT_START
    objects = set(_text_objects(file) if is_text else _binary_objects(file))
    has_hips = any(kind == b"Model" and HIPS.fullmatch(name) for kind, name in objects)
    moves = any(kind == CURVE for kind, _ in objects)
    if not (has_hips and moves and ANIMATION in objects):
        raise RefusedFileError(NOT_MIXAMO)
