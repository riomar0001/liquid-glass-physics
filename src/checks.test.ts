import { runChecks } from "./checks";

test("every physics check passes and covers the reference values", () => {
  const checks = runChecks();
  expect(checks.length).toBeGreaterThanOrEqual(7);
  for (const c of checks) expect(c, c.name).toMatchObject({ pass: true });
});
