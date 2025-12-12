import React from "react";
import CinemaSeatBooking from "./componance/cinima-seat-booking";
import "./App.css";

function App() {
  return (
    <div>
      <CinemaSeatBooking
        layout={{ rows: 8, seatsPerRow: 12, aislePosition: 6 }}
        seatTypes={{
          Regular: { name: "Regular", price: 150, rows: [0, 1, 2] },
          Premium: { name: "Premium", price: 250, rows: [3, 4, 5] },
          VIP: { name: "VIP", price: 350, rows: [6, 7] },
        }}
        onBookingComplete={(payload) => {
          console.log("Booking complete:", payload);
          // payload: { seats, seatIds, totalPrice, date }
        }}
      />
    </div>
  );
}

export default App;
