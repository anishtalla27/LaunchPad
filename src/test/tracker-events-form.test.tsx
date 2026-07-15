import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TrackerProvider } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

function renderEventsTab() {
  return render(
    <TrackerProvider>
      <MemoryRouter initialEntries={["/tracker?tab=events"]}>
        <TrackerPage />
      </MemoryRouter>
    </TrackerProvider>
  );
}

// Regression tests for QA report H7: a valid event could not be saved because
// the Add Event button was silently disabled. The button now stays clickable
// and points at the specific field that is missing, and a typed date is
// captured into state even if a change event was missed.
describe("Events form validation (H7)", () => {
  beforeEach(() => window.localStorage.clear());

  it("saves a valid event with name, date, location, booth fee, and goal", () => {
    renderEventsTab();
    fireEvent.click(screen.getByRole("button", { name: /new event/i }));

    fireEvent.change(screen.getByPlaceholderText(/school market/i), { target: { value: "Moonlight Makers Market" } });
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-07-20" } });
    fireEvent.change(screen.getByPlaceholderText(/school gym/i), { target: { value: "Town Square" } });
    fireEvent.change(screen.getByPlaceholderText(/sell 15 items/i), { target: { value: "Sell 20 bracelets" } });

    fireEvent.click(screen.getByRole("button", { name: /add event/i }));

    expect(screen.getByText("Moonlight Makers Market")).toBeInTheDocument();
    // Form closed on success (New Event button is back).
    expect(screen.getByRole("button", { name: /new event/i })).toBeInTheDocument();
  });

  it("shows the specific missing field instead of a silently disabled button", () => {
    renderEventsTab();
    fireEvent.click(screen.getByRole("button", { name: /new event/i }));

    // Name only, no date.
    fireEvent.change(screen.getByPlaceholderText(/school market/i), { target: { value: "Spring Fair" } });

    const addButton = screen.getByRole("button", { name: /add event/i });
    expect(addButton).toBeEnabled();

    fireEvent.click(addButton);

    // Nothing saved, and the blocking field is called out.
    expect(screen.getByText(/pick a date for this event/i)).toBeInTheDocument();
    expect(screen.queryByText("Spring Fair", { selector: "p.text-base" })).not.toBeInTheDocument();
  });

  it("captures a date committed only on blur (defensive sync)", () => {
    renderEventsTab();
    fireEvent.click(screen.getByRole("button", { name: /new event/i }));

    fireEvent.change(screen.getByPlaceholderText(/school market/i), { target: { value: "Blur Test Market" } });

    // Simulate a value that lands on the element without a React change event,
    // then blur — the onBlur handler must pull it into state.
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    dateInput.value = "2026-07-20";
    fireEvent.blur(dateInput);

    fireEvent.click(screen.getByRole("button", { name: /add event/i }));

    expect(screen.getByText("Blur Test Market")).toBeInTheDocument();
  });
});
