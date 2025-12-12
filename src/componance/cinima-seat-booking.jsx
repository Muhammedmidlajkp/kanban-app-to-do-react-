import React, { useMemo, useState, useEffect } from "react";
import { v4 as uuidv4 } from "uuid"; // install if needed: npm i uuid

// CinemaSeatBooking (date-aware) with named bookings and booking list
// - Tracks bookings per-date in localStorage under "booked-seats-by-date" as { "YYYY-MM-DD": ["A1","B2"] }
// - Booking records (named) are stored under "booking-records-by-date" as { "YYYY-MM-DD": [{ id, name, seats, totalPrice, createdAt }] }
// - Selected seats persisted per-date under "selected-seats-<YYYY-MM-DD>"

const CinemaSeatBooking = ({
  layout = { rows: 8, seatsPerRow: 12, aislePosition: 5 },
  seatType = {
    Regular: { name: "Regular", price: 150, rows: [0, 1, 2] },
    Premium: { name: "Premium", price: 250, rows: [3, 4, 5] },
    VIP: { name: "VIP", price: 350, rows: [6, 7] },
  },
  bookedSeats = [], // can be array (global) or object { "YYYY-MM-DD": ["A1","A2"] }
  currency = "$",
  onBookingComplete = () => {},
  title = "Cinema Hall Booking",
  subtitle = "Choose your preferred seats",
}) => {
  // colors and mapping
  const colors = [
    "fuchsia",
    "violet",
    "sky",
    "emerald",
    "amber",
    "rose",
    "cyan",
    "slate",
  ];

  const getSeatTypeFromRow = (row) => {
    const seatTypeEntries = Object.entries(seatType);
    for (let i = 0; i < seatTypeEntries.length; i++) {
      const [type, config] = seatTypeEntries[i];
      if (config.rows.includes(row)) {
        const color = colors[i % colors.length];
        return { type, color, ...config };
      }
    }
    const [firstType, firstConfig] = seatTypeEntries[0] || ["Regular", { price: 150, rows: [] }];
    return { type: firstType, color: colors[0], ...firstConfig };
  };

  // --- date helpers ---
  const formatDate = (d) => {
    const dt = typeof d === "string" ? new Date(d) : d;
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };
  const todayStr = formatDate(new Date());

  // --- localStorage helpers ---
  const loadJSON = (key) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };
  const saveJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // ignore
    }
  };

  // --- bookedByDate (seat ids reserved per date, includes __global) ---
  const loadBookedByDate = () => {
    const parsed = loadJSON("booked-seats-by-date");
    return parsed && typeof parsed === "object" ? parsed : {};
  };

  const [bookedByDate, setBookedByDate] = useState(() => {
    const stored = loadBookedByDate();
    if (Array.isArray(bookedSeats)) {
      const copy = { ...stored };
      copy["__global"] = Array.from(new Set([...(copy["__global"] || []), ...bookedSeats]));
      return copy;
    } else if (bookedSeats && typeof bookedSeats === "object") {
      const copy = { ...stored };
      Object.entries(bookedSeats).forEach(([date, arr]) => {
        copy[date] = Array.from(new Set([...(copy[date] || []), ...(Array.isArray(arr) ? arr : [])]));
      });
      return copy;
    }
    return stored;
  });

  useEffect(() => {
    saveJSON("booked-seats-by-date", bookedByDate);
  }, [bookedByDate]);

  // --- bookingRecordsByDate: named bookings meta ---
  const loadBookingRecords = () => {
    const parsed = loadJSON("booking-records-by-date");
    return parsed && typeof parsed === "object" ? parsed : {};
  };
  const [bookingRecordsByDate, setBookingRecordsByDate] = useState(() => loadBookingRecords());

  useEffect(() => {
    saveJSON("booking-records-by-date", bookingRecordsByDate);
  }, [bookingRecordsByDate]);

  // --- selected date ---
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // build seat map considering global + date bookings
  const buildSeatsForDate = (dateStr) => {
    const globalBooked = Array.isArray(bookedByDate["__global"]) ? bookedByDate["__global"] : [];
    const dateBooked = Array.isArray(bookedByDate[dateStr]) ? bookedByDate[dateStr] : [];
    const allBooked = Array.from(new Set([...(globalBooked || []), ...(dateBooked || [])]));

    const seats = [];
    for (let row = 0; row < layout.rows; row++) {
      const seatRow = [];
      const seatTypeInfo = getSeatTypeFromRow(row);
      for (let seat = 0; seat < layout.seatsPerRow; seat++) {
        const seatId = `${String.fromCharCode(65 + row)}${seat + 1}`;
        seatRow.push({
          id: seatId,
          row,
          seat,
          type: seatTypeInfo?.type || "Regular",
          price: seatTypeInfo?.price || 150,
          color: seatTypeInfo?.color || "fuchsia",
          status: allBooked.includes(seatId) ? "booked" : "available",
          selected: false,
        });
      }
      seats.push(seatRow);
    }
    return seats;
  };

  // seats state rebuild when date or bookedByDate changes
  const [seats, setSeats] = useState(() => buildSeatsForDate(selectedDate));

  useEffect(() => {
    setSeats(buildSeatsForDate(selectedDate));
    // restore selected IDs for the date
    try {
      const savedIds = loadJSON(`selected-seats-${selectedDate}`) || [];
      if (Array.isArray(savedIds) && savedIds.length > 0) {
        setSeats((prev) =>
          prev.map((row) =>
            row.map((s) => ({ ...s, selected: savedIds.includes(s.id) && s.status !== "booked" }))
          )
        );
        const actualSelected = savedIds
          .map((id) => buildSeatsForDate(selectedDate).flat().find((x) => x.id === id))
          .filter(Boolean)
          .filter((x) => x.status !== "booked");
        setSelectedSeats(actualSelected);
      } else {
        setSelectedSeats([]);
      }
    } catch (e) {
      setSelectedSeats([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, JSON.stringify(bookedByDate)]);

  // selected seats for current date (seat objects)
  const [selectedSeats, setSelectedSeats] = useState([]);

  useEffect(() => {
    try {
      const ids = selectedSeats.map((s) => s.id);
      saveJSON(`selected-seats-${selectedDate}`, ids);
    } catch (e) {}
  }, [selectedSeats, selectedDate]);

  // color classes (same as before)
  const colorClassMap = {
    fuchsia: "bg-fuchsia-900/10 border-fuchsia-400 text-fuchsia-300 hover:bg-fuchsia-900/20",
    violet: "bg-violet-900/10 border-violet-400 text-violet-300 hover:bg-violet-900/20",
    sky: "bg-sky-900/10 border-sky-400 text-sky-300 hover:bg-sky-900/20",
    emerald: "bg-emerald-900/10 border-emerald-400 text-emerald-300 hover:bg-emerald-900/20",
    amber: "bg-amber-900/10 border-amber-400 text-amber-300 hover:bg-amber-900/20",
    rose: "bg-rose-900/10 border-rose-400 text-rose-300 hover:bg-rose-900/20",
    cyan: "bg-cyan-900/10 border-cyan-400 text-cyan-300 hover:bg-cyan-900/20",
    slate: "bg-slate-900/10 border-slate-400 text-slate-300 hover:bg-slate-900/20",
  };
  const getColorClass = (colorName) => colorClassMap[colorName] || colorClassMap.fuchsia;

  const getSeatClassName = (seat) => {
    const base =
      "w-9 h-9 sm:w-11 sm:h-11 lg:w-12 lg:h-12 m-1 rounded-full border-2 cursor-pointer transition-all duration-200 flex items-center justify-center text-xs sm:text-sm font-semibold shadow-md";

    if (seat.status === "booked") {
      return `${base} bg-gray-700 border-gray-600 text-gray-400 cursor-not-allowed opacity-80`;
    }

    if (seat.selected) {
      return `${base} bg-green-500 border-green-400 text-white scale-110 shadow-[0_6px_24px_rgba(34,197,94,0.25)]`;
    }

    return `${base} ${getColorClass(seat.color)}`;
  };

  const handleSeatClick = (rowIndex, seatIndex) => {
    const seat = seats[rowIndex][seatIndex];
    if (seat.status === "booked") return;

    const wasSelected = seat.selected;

    setSeats((prev) =>
      prev.map((r, rIdx) =>
        r.map((s, sIdx) => {
          if (rIdx === rowIndex && sIdx === seatIndex) return { ...s, selected: !s.selected };
          return s;
        })
      )
    );

    if (wasSelected) {
      setSelectedSeats((prev) => prev.filter((x) => x.id !== seat.id));
    } else {
      setSelectedSeats((prev) => [...prev, { ...seat, selected: true }]);
    }
  };

  const renderSeatSection = (seatRow, startIndex, endIndex) => {
    return (
      <div className="flex items-center">
        {seatRow.slice(startIndex, endIndex).map((seat, idx) => (
          <div
            key={seat.id}
            className={getSeatClassName(seat)}
            title={`${seat.id} - ${seat.type} - ${currency}${seat.price}`}
            onClick={() => handleSeatClick(seat.row, startIndex + idx)}
            role="button"
            aria-pressed={seat.selected}
          >
            <span className="select-none">{startIndex + idx + 1}</span>
          </div>
        ))}
      </div>
    );
  };

  const uniqueSeatTypes = Object.entries(seatType).map(([type, config], index) => ({
    type,
    color: colors[index % colors.length],
    ...config,
  }));

  const getTotalPrice = () => selectedSeats.reduce((t, s) => t + s.price, 0);

  // booking name field
  const [bookingName, setBookingName] = useState("");

  // booking: mark selected seats as booked for the selectedDate and create a named booking record
  const handleBooking = () => {
    if (selectedSeats.length === 0) return;

    const newlyBookedIds = selectedSeats.map((s) => s.id);
    const total = getTotalPrice();

    // update seats state (visual)
    setSeats((prev) =>
      prev.map((row) =>
        row.map((s) => {
          if (newlyBookedIds.includes(s.id)) {
            return { ...s, status: "booked", selected: false };
          }
          return s;
        })
      )
    );

    // update bookedByDate for the selected date (persist seat ids)
    setBookedByDate((prev) => {
      const prevForDate = Array.isArray(prev[selectedDate]) ? prev[selectedDate] : [];
      const updatedForDate = Array.from(new Set([...(prevForDate || []), ...newlyBookedIds]));
      const next = { ...prev, [selectedDate]: updatedForDate };
      try {
        saveJSON("booked-seats-by-date", next);
      } catch (e) {}
      return next;
    });

    // create booking record with name
    const record = {
      id: uuidv4 ? uuidv4() : String(Date.now()),
      name: bookingName && bookingName.trim() ? bookingName.trim() : `Booking ${new Date().toLocaleString()}`,
      seats: newlyBookedIds,
      totalPrice: total,
      createdAt: new Date().toISOString(),
    };
    setBookingRecordsByDate((prev) => {
      const prevList = Array.isArray(prev[selectedDate]) ? prev[selectedDate] : [];
      const next = { ...prev, [selectedDate]: [record, ...prevList] };
      try {
        saveJSON("booking-records-by-date", next);
      } catch (e) {}
      return next;
    });

    // clear saved selected seats for this date and local state
    try {
      saveJSON(`selected-seats-${selectedDate}`, []);
    } catch (e) {}
    setSelectedSeats([]);
    setBookingName("");

    // callback + UI notice
    onBookingComplete({
      seats: newlyBookedIds,
      totalPrice: total,
      seatIds: newlyBookedIds,
      date: selectedDate,
      bookingRecord: record,
    });
    alert(`Booked ${newlyBookedIds.length} seats for "${record.name}" on ${selectedDate} — ${currency}${total}`);
  };

  const handleClearSelection = () => {
    setSeats((prev) => prev.map((r) => r.map((s) => ({ ...s, selected: false }))));
    setSelectedSeats([]);
    try {
      saveJSON(`selected-seats-${selectedDate}`, []);
    } catch (e) {}
  };

  // remove a booking record (and free seats for that date)
  const removeBookingRecord = (date, recordId) => {
    const recs = bookingRecordsByDate[date] || [];
    const record = recs.find((r) => r.id === recordId);
    if (!record) return;

    // remove record from records store
    const updatedRecs = recs.filter((r) => r.id !== recordId);
    const updatedRecords = { ...bookingRecordsByDate, [date]: updatedRecs };
    if (updatedRecs.length === 0) delete updatedRecords[date];
    setBookingRecordsByDate(updatedRecords);
    saveJSON("booking-records-by-date", updatedRecords);

    // remove those seat ids from bookedByDate[date]
    setBookedByDate((prev) => {
      const prevForDate = Array.isArray(prev[date]) ? prev[date] : [];
      const freed = prevForDate.filter((id) => !record.seats.includes(id));
      const next = { ...prev };
      if (freed.length > 0) next[date] = freed;
      else delete next[date];
      saveJSON("booked-seats-by-date", next);
      // if the currently selected date is this date, rebuild seats
      if (date === selectedDate) {
        setSeats(buildSeatsForDate(selectedDate));
      }
      return next;
    });
  };

  // optional: clear all stored bookings and records
  const clearAllStoredBookings = () => {
    try {
      localStorage.removeItem("booked-seats-by-date");
      localStorage.removeItem("booking-records-by-date");
      // rebuild
      setBookedByDate({});
      setBookingRecordsByDate({});
      setSeats(buildSeatsForDate(selectedDate));
      setSelectedSeats([]);
    } catch (e) {}
  };

  // UI: bookings grouped date-wise sorted (desc)
  const bookingsGrouped = useMemo(() => {
    const entries = Object.entries(bookingRecordsByDate || {});
    // sort dates descending
    entries.sort((a, b) => (a[0] < b[0] ? 1 : -1));
    return entries;
  }, [bookingRecordsByDate]);

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-indigo-900 via-black to-purple-950 text-white p-6">
      <style>{`
        @keyframes subtle-pop { from { transform: translateY(6px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
        .animate-subtle { animation: subtle-pop 420ms ease-out; }
      `}</style>

      <div className="max-w-6xl mx-auto bg-black/40 backdrop-blur-md rounded-2xl shadow-2xl p-6 animate-subtle">
        <header className="text-center mb-6">
          <h1 className="text-3xl lg:text-4xl font-extrabold mb-1 bg-gradient-to-r from-pink-400 to-purple-400 bg-clip-text text-transparent drop-shadow-lg">
            {title}
          </h1>
          <p className="text-sm text-gray-300">{subtitle}</p>

          {/* date selector (only input kept) */}
          <div className="mt-3 flex items-center justify-center gap-3">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-md px-3 py-1 text-black text-sm"
              aria-label="Select date for booking"
              max="2099-12-31"
            />
          </div>
        </header>

        {/* screen */}
        <div className="mb-8">
          <div className="w-full h-3 rounded-full bg-white/90 shadow-[0_8px_40px_rgba(255,255,255,0.08)] mx-auto max-w-3xl" />
          <p className="text-center text-xs text-gray-300 font-medium mt-2 tracking-widest">SCREEN — {selectedDate}</p>
        </div>

        {/* seat map */}
        <div className="mb-6 overflow-x-auto">
          <div className="flex flex-col items-center min-w-max">
            {seats.map((row, rowIndex) => (
              <div key={rowIndex} className="flex items-center mb-3">
                <span className="w-8 text-center font-bold text-sm text-gray-200">{String.fromCharCode(65 + rowIndex)}</span>

                {renderSeatSection(row, 0, layout.aislePosition)}

                {/* aisle */}
                <div className="w-6"></div>

                {renderSeatSection(row, layout.aislePosition, layout.seatsPerRow)}
              </div>
            ))}
          </div>
        </div>

        {/* legend */}
        <div className="flex flex-wrap justify-center gap-6 mb-6 p-4 rounded-xl bg-black/30">
          {uniqueSeatTypes.map((t) => (
            <div key={t.type} className="flex items-center gap-2">
              <div className={`w-6 h-6 rounded-full border-2 ${getColorClass(t.color)}`} />
              <span className="text-sm text-gray-200">{t.name} {currency}{t.price}</span>
            </div>
          ))}

          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-green-500 border-2 border-green-400 shadow-[0_4px_14px_rgba(34,197,94,0.18)]" />
            <span className="text-sm text-gray-200">Selected</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-gray-700 border-2 border-gray-600" />
            <span className="text-sm text-gray-200">Booked</span>
          </div>
        </div>

        {/* booking summary + actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <div className="md:col-span-2 bg-black/30 p-4 rounded-xl">
            <h3 className="font-bold text-lg mb-2">Booking Summary</h3>

            {selectedSeats.length > 0 ? (
              <div>
                <p className="mb-1 text-sm text-gray-200">Selected Seats: <span className="font-medium">{selectedSeats.map((s) => s.id).join(", ")}</span></p>
                <p className="mb-2 text-sm text-gray-200">Number of Seats: <span className="font-medium">{selectedSeats.length}</span></p>
                <p className="text-xl font-bold text-green-400 mb-3">Total: {currency}{getTotalPrice()}</p>

                {/* booking name */}
                <div className="mb-3">
                  <label className="text-xs text-gray-300 block mb-1">Booking name (optional)</label>
                  <input
                    type="text"
                    value={bookingName}
                    onChange={(e) => setBookingName(e.target.value)}
                    placeholder="e.g. John - Evening show"
                    className="w-full rounded-md px-3 py-2 bg-white/5 border border-white/10 text-black"
                  />
                </div>

                <div className="flex gap-3">
                  <button onClick={handleBooking} className="px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-black font-semibold shadow-md">Create Booking</button>
                  <button onClick={handleClearSelection} className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200">Clear</button>
                </div>
              </div>
            ) : (
              <p className="text-gray-300">No seats selected — click seats to choose.</p>
            )}
          </div>

          <div className="bg-black/30 p-4 rounded-xl">
            <h4 className="font-bold mb-2">Quick Info</h4>
            <p className="text-sm text-gray-300">Click to select. Click again to unselect. Booked seats are not clickable.</p>
            <p className="text-sm text-gray-300 mt-2">Tip: Use the date picker to switch days and check bookings for each date.</p>
            <div className="mt-4">
              <p className="text-xs text-gray-400">Selected count: <span className="font-semibold text-gray-200">{selectedSeats.length}</span></p>
              <p className="text-xs text-gray-400">Price per seat types visible in legend</p>
              <button onClick={clearAllStoredBookings} className="mt-3 text-xs text-red-400 underline">Clear all stored bookings</button>
            </div>
          </div>
        </div>

        {/* --- Bookings area (below booking summary), grouped date-wise --- */}
        <div className="mt-6 bg-black/20 p-4 rounded-xl">
          <h3 className="font-bold text-lg mb-3">Your Bookings (date-wise)</h3>

          {bookingsGrouped.length === 0 ? (
            <p className="text-sm text-gray-300">No bookings yet.</p>
          ) : (
            bookingsGrouped.map(([date, recs]) => (
              <div key={date} className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold">{date}</h4>
                  <span className="text-xs text-gray-400">{recs.length} booking(s)</span>
                </div>

                <div className="space-y-2">
                  {recs.map((r) => (
                    <div key={r.id} className="p-3 bg-black/30 rounded-md flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium">{r.name}</div>
                        <div className="text-xs text-gray-300">Seats: <span className="font-mono">{r.seats.join(", ")}</span></div>
                        <div className="text-xs text-gray-300">Total: {currency}{r.totalPrice}</div>
                        <div className="text-xs text-gray-400">Created: {new Date(r.createdAt).toLocaleString()}</div>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <button
                          onClick={() => {
                            // quick view: show seat ids (alert is fine)
                            alert(`${r.name} — ${date}\nSeats: ${r.seats.join(", ")}\nTotal: ${currency}${r.totalPrice}`);
                          }}
                          className="text-xs px-2 py-1 rounded bg-white/5 hover:bg-white/10"
                        >
                          View
                        </button>

                        <button
                          onClick={() => {
                            if (window.confirm(`Delete booking "${r.name}" on ${date}? This will free the seats.`)) {
                              removeBookingRecord(date, r.id);
                            }
                          }}
                          className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CinemaSeatBooking;
