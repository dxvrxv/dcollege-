import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE_OFFSET_MINUTES = Number(process.env.TZ_OFFSET_MINUTES ?? 420);
const MINIMUM_ATTENDANCE_GAP_SECONDS = Number(process.env.MIN_GAP_SECONDS ?? 60);

const createJsonResponse = (responseBody, status = 200) => NextResponse.json(responseBody, { status });

const createRejectedAttendanceResponse = (status = 200, message) =>
  createJsonResponse({ buzzer: "long_beep", ...(message ? { message } : {}) }, status);

// Convert "HH:MM[:SS]" to minutes since midnight.
function convertTimeStringToMinutes(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  return hours * 60 + minutes;
}

export async function POST(request) {
  try {
    // Parse the request body.
    const requestBody = await request.json().catch(() => null);
    if (!requestBody) return createRejectedAttendanceResponse(400, "Invalid JSON");

    const { device_key: deviceKey, rfid_uid: rfidUid, tapped_at: tappedAt } = requestBody;

    // Validate the device key.
    if (!process.env.DEVICE_SECRET_KEY || deviceKey !== process.env.DEVICE_SECRET_KEY) {
      return createRejectedAttendanceResponse(401, "Unauthorized");
    }
    const normalizedCardUid = String(rfidUid || "").trim().replace(/[\s:-]/g, "").toUpperCase();
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(normalizedCardUid)) return createRejectedAttendanceResponse(400, "rfid_uid invalid");

    // Create a Supabase client with the service role for server-side attendance writes.
    const supabaseAdminClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    // Find the account assigned to this RFID card.
    const { data: user, error: userError } = await supabaseAdminClient
      .from("users")
      .select("id, nama, active")
      .ilike("rfid_uid", normalizedCardUid)
      .maybeSingle();

    if (userError) throw userError;
    if (!user) {
      const { data: enrollmentSession, error: enrollmentSessionError } = await supabaseAdminClient
        .from("rfid_enrollment_sessions")
        .select("id")
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (enrollmentSessionError) throw enrollmentSessionError;
      if (enrollmentSession) {
        const { data: capturedSession, error: captureError } = await supabaseAdminClient
          .from("rfid_enrollment_sessions")
          .update({ status: "scanned", scanned_uid: normalizedCardUid })
          .eq("id", enrollmentSession.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString())
          .select("id")
          .maybeSingle();
        if (captureError) throw captureError;
        if (capturedSession) {
          return createJsonResponse({
            buzzer: "short_beep",
            message: "UID terbaca. Selesaikan pendaftaran di halaman admin.",
          });
        }
      }
      return createRejectedAttendanceResponse(200, "User not found / inactive");
    }
    if (!user.active) return createRejectedAttendanceResponse(200, "User not found / inactive");

    // Use the server time when the supplied tap timestamp is missing or invalid.
    let tapTimestamp = tappedAt ? new Date(tappedAt) : new Date();
    if (isNaN(tapTimestamp.getTime())) tapTimestamp = new Date();

    // Shift to local time and read the UTC components to avoid host timezone differences.
    const localTapDate = new Date(tapTimestamp.getTime() + TIME_ZONE_OFFSET_MINUTES * 60_000);
    const attendanceDate = localTapDate.toISOString().slice(0, 10);
    const currentLocalTimeMinutes =
      localTapDate.getUTCHours() * 60 + localTapDate.getUTCMinutes() + localTapDate.getUTCSeconds() / 60;

    // Load configured shifts and the user's attendance records for this date.
    const [{ data: shifts, error: shiftQueryError }, { data: attendanceRecords, error: attendanceQueryError }] =
      await Promise.all([
        supabaseAdminClient.from("shifts").select("*").order("start_time", { ascending: true }),
        supabaseAdminClient.from("attendances").select("*").eq("user_id", user.id).eq("date", attendanceDate),
      ]);
    if (shiftQueryError) throw shiftQueryError;
    if (attendanceQueryError) throw attendanceQueryError;
    if (!shifts || shifts.length === 0) return createRejectedAttendanceResponse(200, "No shifts configured");

    // Keep shifts whose time windows include the tap time, including the configured tolerance.
    const matchingShifts = shifts.filter(shift => {
      const shiftStartMinutes = convertTimeStringToMinutes(shift.start_time);
      const shiftEndMinutes = convertTimeStringToMinutes(shift.end_time);
      return currentLocalTimeMinutes >= shiftStartMinutes - shift.tolerance_minutes &&
        currentLocalTimeMinutes <= shiftEndMinutes + shift.tolerance_minutes;
    });
    if (matchingShifts.length === 0) return createRejectedAttendanceResponse(200, "Outside any shift window");

    const attendanceByShiftId = new Map((attendanceRecords ?? []).map(attendanceRecord => [attendanceRecord.shift_id, attendanceRecord]));

    // Prefer an open check-in, then an unused shift; otherwise attendance is complete.
    const shiftWithOpenCheckIn = matchingShifts.find(shift => {
      const attendanceRecord = attendanceByShiftId.get(shift.id);
      return attendanceRecord && attendanceRecord.checkin_at && !attendanceRecord.checkout_at;
    });
    const unusedShift = matchingShifts.find(shift => !attendanceByShiftId.has(shift.id));

    // ---- CHECK-OUT ----
    if (shiftWithOpenCheckIn) {
      const attendanceRecord = attendanceByShiftId.get(shiftWithOpenCheckIn.id);

      const elapsedSeconds = (tapTimestamp.getTime() - new Date(attendanceRecord.checkin_at).getTime()) / 1000;
      if (elapsedSeconds < MINIMUM_ATTENDANCE_GAP_SECONDS) return createRejectedAttendanceResponse(200, "Double tap");

      const onTimeCheckOutLimitMinutes =
        convertTimeStringToMinutes(shiftWithOpenCheckIn.end_time) + shiftWithOpenCheckIn.tolerance_minutes;
      const isLate = currentLocalTimeMinutes > onTimeCheckOutLimitMinutes;

      const { error: updateError } = await supabaseAdminClient
        .from("attendances")
        .update({
          checkout_at: tapTimestamp.toISOString(),
          checkout_status: isLate ? "late" : "ontime",
        })
        .eq("id", attendanceRecord.id)
        .is("checkout_at", null); // Guard against a concurrent check-out.
      if (updateError) throw updateError;

      return createJsonResponse({
        action: "checkout",
        nama: user.nama,
        shift: shiftWithOpenCheckIn.nama_shift,
        status: isLate ? "late" : "ontime",
        buzzer: isLate ? "medium_beep" : "short_beep",
      });
    }

    // ---- CHECK-IN ----
    if (unusedShift) {
      const onTimeCheckInLimitMinutes =
        convertTimeStringToMinutes(unusedShift.start_time) + unusedShift.tolerance_minutes;
      const isLate = currentLocalTimeMinutes > onTimeCheckInLimitMinutes;

      const { error: insertError } = await supabaseAdminClient.from("attendances").insert({
        user_id: user.id,
        shift_id: unusedShift.id,
        date: attendanceDate,
        checkin_at: tapTimestamp.toISOString(),
        checkin_status: isLate ? "late" : "ontime",
      });
      if (insertError) throw insertError; // Includes unique-constraint violations from duplicate taps.

      return createJsonResponse({
        action: "checkin",
        nama: user.nama,
        shift: unusedShift.nama_shift,
        status: isLate ? "late" : "ontime",
        buzzer: isLate ? "medium_beep" : "short_beep",
      });
    }

    // ---- Attendance is already complete ----
    return createRejectedAttendanceResponse(200, "Attendance already complete");
  } catch (caughtError) {
    console.error("[attendance/tap] error:", caughtError);
    return createRejectedAttendanceResponse(200, "Server error");
  }
}