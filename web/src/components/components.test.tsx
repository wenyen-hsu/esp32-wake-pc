import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "../api";
import type { AppState } from "../types";
import { Actions } from "./Actions";
import { Login } from "./Login";
import { StatusCard, caffeinateLabel } from "./StatusCard";

const { apiMock } = vi.hoisted(() => ({
  apiMock: { login: vi.fn(), wake: vi.fn(), caffeinate: vi.fn(), stopCaffeinate: vi.fn(), sleep: vi.fn(), saveSettings: vi.fn() },
}));
vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), api: apiMock }));

const base: AppState = {
  esp: { online: true, ble: true, busy: false, rssi: -50, lastSeen: 1 },
  caffeinate: { active: false, until: null },
  settings: {
    caffeinateOnWake: true, caffeinateMinutes: 60,
    delays: { afterWakeMs: 1500, afterPasswordMs: 4000, terminalOpenMs: 2000, afterCommandMs: 500 },
  },
  log: [],
};

beforeEach(() => Object.values(apiMock).forEach((m) => m.mockReset().mockResolvedValue({})));
afterEach(() => vi.clearAllMocks());

describe("Login", () => {
  test("submits a 6 digit PIN and reports success", async () => {
    const onSuccess = vi.fn();
    render(<Login onSuccess={onSuccess} />);
    const button = screen.getByRole("button", { name: "Unlock" });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("PIN"), "12a3456");
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(apiMock.login).toHaveBeenCalledWith("123456");
    expect(onSuccess).toHaveBeenCalled();
  });

  test("shows the server error and clears the PIN", async () => {
    apiMock.login.mockRejectedValue(new ApiError(401, "Wrong PIN"));
    render(<Login onSuccess={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("PIN"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong PIN");
    expect(screen.getByLabelText("PIN")).toHaveValue("");
  });
});

describe("Actions", () => {
  test("wake sends the saved defaults", async () => {
    render(<Actions state={base} />);
    await userEvent.click(screen.getByRole("button", { name: "Wake Mac" }));
    expect(apiMock.wake).toHaveBeenCalledWith({ caffeinate: true, minutes: 60 });
  });

  test("overrides: caffeinate off and different preset", async () => {
    render(<Actions state={base} />);
    await userEvent.click(screen.getByRole("button", { name: "4h" }));
    await userEvent.click(screen.getByRole("button", { name: "Wake Mac" }));
    expect(apiMock.wake).toHaveBeenLastCalledWith({ caffeinate: true, minutes: 240 });
    await userEvent.click(screen.getByLabelText("Run caffeinate"));
    await userEvent.click(screen.getByRole("button", { name: "30m" }));
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));
    expect(apiMock.caffeinate).toHaveBeenCalledWith(30);
    await userEvent.click(screen.getByRole("button", { name: "Wake Mac" }));
    expect(apiMock.wake).toHaveBeenLastCalledWith({ caffeinate: false, minutes: 30 });
  });

  test("offers a 10 minute preset", async () => {
    render(<Actions state={base} />);
    await userEvent.click(screen.getByRole("button", { name: "10m" }));
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));
    expect(apiMock.caffeinate).toHaveBeenCalledWith(10);
  });

  test("sleep and stop call their endpoints", async () => {
    render(<Actions state={base} />);
    await userEvent.click(screen.getByRole("button", { name: "Sleep Mac" }));
    await userEvent.click(screen.getByRole("button", { name: "Stop caffeinate" }));
    expect(apiMock.sleep).toHaveBeenCalled();
    expect(apiMock.stopCaffeinate).toHaveBeenCalled();
  });

  test("all buttons are disabled when the ESP is offline; only Wake stays enabled when Bluetooth is down", () => {
    const offline: AppState = { ...base, esp: { ...base.esp, online: false } };
    const { unmount } = render(<Actions state={offline} />);
    expect(screen.getByRole("button", { name: "Wake Mac" })).toBeDisabled();
    unmount();
    render(<Actions state={{ ...base, esp: { ...base.esp, ble: false } }} />);
    expect(screen.getByRole("button", { name: "Wake Mac" })).toBeEnabled(); // Wake waits for the link
    expect(screen.getByRole("button", { name: "Sleep Mac" })).toBeDisabled();
    expect(screen.getByText(/isn't linked over Bluetooth/)).toBeInTheDocument();
  });

  test("shows API errors", async () => {
    apiMock.wake.mockRejectedValue(new ApiError(409, "ESP is busy with another action"));
    render(<Actions state={base} />);
    await userEvent.click(screen.getByRole("button", { name: "Wake Mac" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("busy"));
  });
});

describe("StatusCard", () => {
  test("reflects ESP and bluetooth state", () => {
    render(<StatusCard state={{ ...base, esp: { ...base.esp, ble: false } }} connection="live" />);
    expect(screen.getByText("ESP online")).toBeInTheDocument();
    expect(screen.getByText("Bluetooth not linked")).toBeInTheDocument();
  });
  test("caffeinate labels", () => {
    expect(caffeinateLabel({ active: false, until: null })).toBe("Caffeinate off");
    expect(caffeinateLabel({ active: true, until: null })).toBe("Caffeinate on until stopped");
    expect(caffeinateLabel({ active: true, until: Date.now() + 1000 })).toMatch(/^Caffeinate on until \d/);
  });
});
