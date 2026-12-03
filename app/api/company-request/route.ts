import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { adminAuth, adminDb, sendPushToUser } from "../../utils/pushServer";

// Žiadosť o firemný účet. Stav (companyStatus) zapisuje len server: používateľ si ho tak nemôže
// sám nastaviť na „approved“. Firemný režim sprístupní až správca na stránke /admin.
// Správcovi príde upozornenie v appke, push a email (len pri novej žiadosti, nie opakovane).
export async function POST(req: NextRequest) {
  try {
    const { idToken } = await req.json();
    if (!idToken) return NextResponse.json({ error: "Chýba token" }, { status: 400 });

    const decoded = await adminAuth().verifyIdToken(idToken);
    const db = adminDb();
    const userRef = db.collection("users").doc(decoded.uid);
    const u = (await userRef.get()).data();
    if (!u) return NextResponse.json({ error: "Používateľ neexistuje" }, { status: 404 });

    if (u.accountType !== "company") return NextResponse.json({ status: u.companyStatus ?? null, skipped: true });
    if (u.companyStatus === "approved") return NextResponse.json({ status: "approved" });
    if (u.companyStatus === "pending") return NextResponse.json({ status: "pending" });

    // nová žiadosť (alebo opätovná po zamietnutí)
    await userRef.update({ companyStatus: "pending", companyRequestedAt: Date.now() });

    const email: string = u.email || decoded.email || "(bez e-mailu)";
    const title = "Žiadosť o firemný účet";
    const body = `${email} žiada o prístup k firemným nástrojom`;

    const admins = await db.collection("users").where("isAdmin", "==", true).get();
    for (const a of admins.docs) {
      await db.collection("notifications").add({
        userId: a.id, type: "company-request", title, body, read: false, pushed: true, createdAt: Date.now(),
      });
      try { await sendPushToUser(a.id, { title, body, link: "/admin" }); } catch {}
    }

    if (process.env.RESEND_API_KEY) {
      const to = process.env.ADMIN_EMAIL || "ticklydo@gmail.com";
      const safe = String(email).replace(/[<>&]/g, "");
      await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: "Ticklydo <noreply@ticklydo.com>",
        to: [to],
        subject: "Žiadosť o firemný účet čaká na schválenie",
        html: `
          <div style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #1a1a1a;">
            <div style="text-align: center; margin-bottom: 28px;">
              <img src="https://www.ticklydo.com/LOGO.png" width="160" style="display: block; margin: 0 auto;" alt="Ticklydo" />
            </div>
            <div style="background: #f8f9fb; border-radius: 16px; padding: 24px; text-align: center;">
              <p style="font-size: 18px; font-weight: 800; margin: 0 0 10px; color: #7c3aed;">Žiadosť o firemný účet</p>
              <p style="font-size: 15px; line-height: 1.6; margin: 0 0 20px;"><strong>${safe}</strong> žiada o prístup k firemným nástrojom.</p>
              <a href="https://www.ticklydo.com/admin" style="display: inline-block; background: linear-gradient(135deg, #7c3aed, #d946ef); color: #fff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 12px 32px; border-radius: 12px;">Otvoriť správu</a>
            </div>
          </div>`,
      });
    }
    return NextResponse.json({ status: "pending" });
  } catch (e) {
    console.error("company-request error:", e);
    return NextResponse.json({ error: "Interná chyba servera" }, { status: 500 });
  }
}
