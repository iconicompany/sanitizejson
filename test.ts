import { cleanJsonString } from "./index";

const testCases = [
  {
    name: "Standard markdown block",
    input: "Here is the JSON:\n```json\n{\"key\": \"value\"}\n```",
    expected: "{\"key\": \"value\"}"
  },
  {
    name: "Broken JSON with unquoted keys and trailing comma",
    input: "{ key: \"value\", }",
    expected: "{\"key\": \"value\"}"
  },
  {
    name: "Literal newlines in string",
    input: "{\n  \"text\": \"This is a\nmulti-line string\"\n}",
    expected: "{\n  \"text\": \"This is a multi-line string\"\n}"
  },
  {
    name: "Invalid backslashes",
    input: "{\"path\": \"C:\\Users\\Admin\"}",
    expected: "{\"path\": \"C:\\\\Users\\\\Admin\"}"
  },
  {
    name: "Curly quotes and replacement characters",
    input: "{\uFFFD \"key\": \u201Cvalue\u201D \uFFFD}",
    expected: "{\"key\": \"value\"}"
  }
];

let failed = 0;

for (const { name, input, expected } of testCases) {
  try {
    const result = cleanJsonString(input);
    const parsedResult = JSON.parse(result);
    const parsedExpected = JSON.parse(expected);
    
    if (JSON.stringify(parsedResult) !== JSON.stringify(parsedExpected)) {
      console.error(`❌ Test failed: ${name}`);
      console.error(`   Input: ${input}`);
      console.error(`   Expected: ${expected}`);
      console.error(`   Got: ${result}`);
      failed++;
    } else {
      console.log(`✅ Test passed: ${name}`);
    }
  } catch (e) {
    console.error(`❌ Test failed with error: ${name}`);
    console.error(e);
    failed++;
  }
}

if (failed > 0) {
  console.error(`\nTotal failures: ${failed}`);
  process.exit(1);
} else {
  console.log(`\nAll tests passed!`);
}
