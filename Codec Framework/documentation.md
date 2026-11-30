# CodecFramework

**CodecFramework** is a schema-driven binary serialization framework designed to encode JavaScript values into compact strings and decode them back into their original structures.

It uses bit-level encoding to minimize storage overhead, allowing multiple values to share a 16-bit storage unit instead of allocating a full JavaScript number or character for every value.

The framework supports:
- Signed and unsigned integers.
- Strings with optional custom character sets.
- Arrays with configurable lengths.
- Fixed-size tuples.
- Objects with predefined properties.
- Dynamic, fixed, and ranged length configurations.

---

## 1. Getting Started

CodecFramework exposes a singleton instance named `Codec`.

```js
import { Codec } from "./codec-framework.js";
```

The primary API consists of two methods:

### `Codec.encode(value, config)`

Encodes a JavaScript value according to the supplied encoding configuration.

**Parameters**
- `value`: The value to encode.
- `config`: The encoding schema describing the value's structure.

**Returns:** An encoded string.

### `Codec.decode(encoded, config)`

Decodes an encoded string using the supplied configuration.

**Parameters**
- `encoded`: The encoded string.
- `config`: The original encoding configuration.

**Returns:** The decoded JavaScript value.

The encoding configuration must match the configuration used during encoding.

---

## 2. Encoding Configuration

Every encoding configuration contains a `type` property that determines how its value is serialized.

### 2.1 NumberEncoding

Encodes a signed or unsigned safe integer using a configurable bit width.

```js
{
    type: "number",
    length: {
        type: Codec.LENGTH_ENUM.FIXED,
        length: 8
    }
}
```

**Properties**

| Property | Type | Description |
|---|---|---|
| `type` | `"number"` | Identifies the encoding type. |
| `length` | `LengthConfig` | Controls the integer's bit width. |
| `signed` | `boolean` | Enables signed integer encoding. |

`length` is optional and defaults to dynamic encoding when omitted.

For unsigned integers using `w` bits:

- Minimum: `0`
- Maximum: `2^w - 1`
- Total representable values: `2^w`

For signed integers using `w` bits:

- Minimum: `-(2^(w - 1))`
- Maximum: `2^(w - 1) - 1`
- Total representable values: `2^w`

**Example**

```js
const config = {
    type: "number",
    length: {
        type: Codec.LENGTH_ENUM.FIXED,
        length: 8
    }
};

const encoded = Codec.encode(200, config);
const decoded = Codec.decode(encoded, config);
```

The value `200` is encoded using 8 bits.

---

### 2.2 StringEncoding

Encodes JavaScript strings.

```js
{
    type: "string",
    length: {
        type: Codec.LENGTH_ENUM.DYNAMIC
    }
}
```

**Properties**

| Property | Type | Description |
|---|---|---|
| `type` | `"string"` | Identifies the encoding type. |
| `length` | `LengthConfig` | Controls the string's character count. |
| `charset` | `Map<string, number>` | Optional custom character set. |

Without a custom charset, every UTF-16 code unit is encoded using 16 bits.

With a custom charset, each character is represented by its corresponding charset index.

The charset can significantly reduce encoded size when the string uses a restricted alphabet.

**Example: Custom Charset**

```js
const charset = new Map([
    ["a", 0],
    ["b", 1],
    ["c", 2],
    ["d", 3]
]);

const config = {
    type: "string",
    length: {
        type: Codec.LENGTH_ENUM.DYNAMIC
    },
    charset
};

const encoded = Codec.encode("abcd", config);
const decoded = Codec.decode(encoded, config);
```

Since the charset contains four characters, each character requires only 2 bits.

**Important:** Charset keys represent individual UTF-16 code units, not complete Unicode code points or grapheme clusters.

---

### 2.3 ArrayEncoding

Encodes arrays containing elements of a predefined encoding configuration.

```js
{
    type: "array",
    length: {
        type: Codec.LENGTH_ENUM.DYNAMIC
    },
    element: {
        type: "number",
        length: {
            type: Codec.LENGTH_ENUM.FIXED,
            length: 8
        }
    }
}
```

**Properties**

| Property | Type | Description |
|---|---|---|
| `type` | `"array"` | Identifies the encoding type. |
| `length` | `LengthConfig` | Controls the array's element count. |
| `element` | `EncodingConfig` | Configuration used for every element. |

Every element is encoded sequentially using the same element configuration.

**Example**

```js
const config = {
    type: "array",
    length: { type: Codec.LENGTH_ENUM.DYNAMIC },
    element: {
        type: "number",
        length: {
            type: Codec.LENGTH_ENUM.FIXED,
            length: 4
        }
    }
};

const encoded = Codec.encode([1, 2, 3, 4], config);
const decoded = Codec.decode(encoded, config);
```

Each element occupies 4 bits.

---

### 2.4 TupleEncoding

Encodes a fixed-size array where every position can have a different encoding configuration.

```js
{
    type: "tuple",
    tuple: [
        { type: "number", length: { type: 1, length: 8 } },
        { type: "number", length: { type: 1, length: 16 } }
    ]
}
```

**Properties**

| Property | Type | Description |
|---|---|---|
| `type` | `"tuple"` | Identifies the encoding type. |
| `tuple` | `EncodingConfig[]` | Configuration for each position. |

Unlike arrays, tuples do not store their length. Their size is determined by their configuration.

**Example**

```js
const config = {
    type: "tuple",
    tuple: [
        {
            type: "number",
            length: { type: 1, length: 8 }
        },
        {
            type: "number",
            length: { type: 1, length: 16 }
        }
    ]
};

const encoded = Codec.encode([255, 65535], config);
const decoded = Codec.decode(encoded, config);
```

The first element uses 8 bits, while the second uses 16 bits.

---

### 2.5 ObjectEncoding

Encodes objects using a predefined property schema.

```js
{
    type: "object",
    properties: {
        id: {
            type: "number",
            length: { type: 1, length: 8 }
        },
        name: {
            type: "string",
            length: { type: 0 }
        }
    }
}
```

**Properties**

| Property | Type | Description |
|---|---|---|
| `type` | `"object"` | Identifies the encoding type. |
| `properties` | `Record<string, EncodingConfig>` | Defines the object's serialized properties. |

Properties are encoded in the order returned by `Object.keys(properties)`.

Only properties defined in the schema are serialized. Additional properties on the input object are ignored.

Missing required properties cause an error.

Decoded objects contain only the properties defined by the schema.

**Example**

```js
const config = {
    type: "object",
    properties: {
        id: {
            type: "number",
            length: { type: 1, length: 8 }
        },
        name: {
            type: "string",
            length: { type: 0 }
        }
    }
};

const value = {
    id: 42,
    name: "Obilox"
};

const encoded = Codec.encode(value, config);
const decoded = Codec.decode(encoded, config);
```

---

## 3. Length Configuration

CodecFramework provides three length modes through `Codec.LENGTH_ENUM`.

```js
Codec.LENGTH_ENUM = {
    DYNAMIC: 0,
    FIXED: 1,
    RANGED: 2
};
```

These modes determine how lengths and numeric bit widths are interpreted.

### 3.1 Dynamic Length

```js
{
    type: Codec.LENGTH_ENUM.DYNAMIC
}
```

Dynamic lengths use a 32-bit unsigned integer to store the value.

For number encodings, this provides a fixed 32-bit width.

For strings and arrays, it stores the number of UTF-16 code units or elements respectively.

### 3.2 Fixed Length

```js
{
    type: Codec.LENGTH_ENUM.FIXED,
    length: 8
}
```

For strings and arrays, the configured length must match the actual length. No length prefix is written.

For numbers, `length` represents the number of bits used to encode the integer.

### 3.3 Ranged Length

```js
{
    type: Codec.LENGTH_ENUM.RANGED,
    range: [10, 100]
}
```

Ranged configurations represent values within an inclusive interval.

The required bit width is calculated using:

`ceil(log2(max - min + 1))`

The encoded value is offset by the minimum:

`encoded = value - min`

During decoding, the minimum is added back.

For strings and arrays, this represents their permitted length range.

For numbers, this represents their permitted numeric range.

**Note:** Ranged lengths cannot have negative minimum values.

---

## 4. Bit-Level Encoding

CodecFramework uses two internal classes to manage bit-level serialization.

### 4.1 BitWriter

`BitWriter` writes values into a string using 16-bit storage units.

**Properties**

| Property | Description |
|---|---|
| `curr` | Currently accumulated 16-bit unit. |
| `used` | Number of occupied bits in the current unit. |
| `out` | Completed output string. |

**Methods**

- `write(value, width)`: Writes an unsigned integer using the specified number of bits.
- `writeString(str)`: Writes each UTF-16 code unit using 16 bits.
- `finish()`: Returns the completed encoded string.

Values can cross 16-bit boundaries. The writer automatically splits them into smaller chunks.

Unused bits in the final storage unit remain zero.

### 4.2 BitReader

`BitReader` reads values from the encoded string.

**Properties**

| Property | Description |
|---|---|
| `pos` | Current bit position. |
| `str` | Encoded input string. |
| `remainingBits` | Number of unread bits. |

**Methods**

- `read(width)`: Reads an unsigned integer using the specified number of bits.
- `readString(length)`: Reads a specified number of UTF-16 code units.
- `assertPadding()`: Validates the final unused bits and rejects unexpected trailing data.

The reader follows the same bit ordering as the writer, allowing encoded values to be reconstructed exactly.

---

## 5. Integer Width Utilities

CodecFramework includes two utility methods for determining the minimum number of bits required to represent an integer.

### `getMinBitsSupportingUint(n)`

Returns the minimum bit width required to represent an unsigned integer.

The calculation is equivalent to:

`ceil(log2(n + 1))`

Examples:

| Input | Required bits |
|---:|---:|
| 0 | 0 |
| 1 | 1 |
| 3 | 2 |
| 7 | 3 |
| 255 | 8 |
| 256 | 9 |

### `getMinBitsSupportingInt(n)`

Returns the minimum bit width required to represent a signed integer using two's complement representation.

Examples:

| Input | Required bits |
|---:|---:|
| 0 | 1 |
| 1 | 2 |
| -1 | 1 |
| 7 | 5 |
| -8 | 4 |
| 127 | 8 |
| -128 | 8 |

Both methods require safe integers.

---

## 6. Error Handling

CodecFramework validates values, configurations, and encoded data.

Common errors include:

| Error | Cause |
|---|---|
| `Invalid bit width` | Width is outside the supported 0-32 range. |
| `Value does not fit bit width` | An unsigned value cannot fit in the specified width. |
| `Expected safe integer` | A numeric value is not a safe integer. |
| `Unsigned integer overflow` | An unsigned integer exceeds its configured width. |
| `Signed integer overflow` | A signed integer exceeds its configured range. |
| `Invalid length configuration` | An unsupported or malformed length configuration was supplied. |
| `Fixed length mismatch` | A value does not match its configured fixed length. |
| `Length outside configured range` | A length is outside its configured interval. |
| `Character not in charset` | A character does not exist in the configured charset. |
| `Missing property` | A required object property is missing. |
| `Unexpected end of encoded data` | The encoded input does not contain enough bits. |
| `Corrupted padding bits` | Unused final bits are not zero. |
| `Unexpected trailing encoded data` | Additional data exists after the decoded value. |

Errors are thrown synchronously.

---

## 7. Encoding Considerations

### Bit ordering

Values are written least-significant-bit first.

The first bit written occupies the lowest available bit position in the current 16-bit storage unit.

### Storage format

The final result is a JavaScript string containing 16-bit code units.

This is a binary-oriented string representation, not a UTF-8 text format.

It should be treated as opaque encoded data rather than ordinary human-readable text.

### Padding

When the encoded bit count is not divisible by 16, the remaining bits in the final code unit are zero-filled.

The decoder validates this padding automatically.

### Configuration compatibility

Decoding requires the same schema used during encoding.

CodecFramework does not embed the encoding configuration into the output.

Consequently, schemas should be versioned or otherwise managed by the application when encoded data needs long-term compatibility.

### Safe integer limitations

Numeric values must be JavaScript safe integers.

The framework does not currently provide floating-point serialization.

---

## 8. Complete Example

The following example demonstrates a more complex object containing numbers, strings, arrays, and tuples.

```js
const config = {
    type: "object",
    properties: {
        id: {
            type: "number",
            length: { type: 1, length: 16 }
        },
        username: {
            type: "string",
            length: { type: 0 }
        },
        inventory: {
            type: "array",
            length: { type: 2, range: [0, 20] },
            element: {
                type: "number",
                length: { type: 1, length: 8 }
            }
        },
        position: {
            type: "tuple",
            tuple: [
                {
                    type: "number",
                    length: { type: 1, length: 16 },
                    signed: true
                },
                {
                    type: "number",
                    length: { type: 1, length: 16 },
                    signed: true
                }
            ]
        }
    }
};

const player = {
    id: 1024,
    username: "ObiloxYT",
    inventory: [1, 5, 12],
    position: [-120, 250]
};

const encoded = Codec.encode(player, config);
const decoded = Codec.decode(encoded, config);
```

The decoded result reconstructs the original schema-defined structure.

---

## 9. API Reference

| Method | Description |
|---|---|
| `encode(value, cfg)` | Encodes a value. |
| `decode(str, cfg)` | Decodes a value. |
| `encodeValue(writer, value, cfg)` | Recursively encodes a value into a writer. |
| `decodeValue(reader, cfg)` | Recursively decodes a value. |
| `writeNumber(writer, value, cfg)` | Encodes an integer. |
| `readNumber(reader, cfg)` | Decodes an integer. |
| `writeLength(writer, value, cfg)` | Encodes a length. |
| `readLength(reader, cfg)` | Decodes a length. |
| `interpretLengthCfg(length)` | Normalizes and validates a length configuration. |
| `getMinBitsSupportingUint(n)` | Calculates unsigned integer width. |
| `getMinBitsSupportingInt(n)` | Calculates signed integer width. |
| `getCharsetInfo(charset)` | Validates and analyzes a charset. |

---

**CodecFramework** provides a compact, schema-driven approach to serialization, with support for variable-width integers and recursively structured data.
