import { Response } from "express";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import jwt from "jsonwebtoken";
import User from "../models/User";
import { AuthRequest } from "../middleware/auth";
import { rpName, rpID, allowedOrigins } from "../config/webauthn";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

// In-memory challenge store — REPLACE WITH REDIS IN PRODUCTION
const challengeStore = new Map<string, string>();

// ─────────────────────────────────────────────────────────────
// ENROLL FINGERPRINT — requires auth
// ─────────────────────────────────────────────────────────────
export const getRegistrationOptions = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, error: "Not authenticated" });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: new Uint8Array(Buffer.from(user._id.toString())),
      userName: user.username,
      userDisplayName: user.username,
      attestationType: "none",
      excludeCredentials: user.credentials.map((c) => ({
        id: c.credentialID,
        transports: c.transports as any,
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
        authenticatorAttachment: "platform",
      },
    });

    challengeStore.set(user._id.toString(), options.challenge);
    res.json({ success: true, options });
  } catch (error: any) {
    console.error("getRegistrationOptions error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to get registration options",
    });
  }
};

export const verifyRegistration = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, error: "Not authenticated" });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const expectedChallenge = challengeStore.get(user._id.toString());
    if (!expectedChallenge) {
      return res.status(400).json({
        success: false,
        error: "No registration challenge. Please retry.",
      });
    }

    const { body } = req;

    const verification = await verifyRegistrationResponse({
      response: body,
      expectedChallenge,
      // ✅ ARRAY of allowed origins — works online & offline
      expectedOrigin: allowedOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res
        .status(400)
        .json({ success: false, error: "Registration verification failed" });
    }

    const { credential } = verification.registrationInfo;

    user.credentials.push({
      credentialID: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: body.response?.transports || [],
      createdAt: new Date(),
    });

    await user.save();
    challengeStore.delete(user._id.toString());

    res.json({ success: true, message: "Fingerprint enrolled successfully" });
  } catch (error: any) {
    console.error("verifyRegistration error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to verify registration",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// LOGIN WITH FINGERPRINT — public
// ─────────────────────────────────────────────────────────────
export const getAuthenticationOptions = async (req: any, res: Response) => {
  try {
    const { username } = req.body;

    if (!username) {
      return res
        .status(400)
        .json({ success: false, error: "Username is required" });
    }

    const user = await User.findOne({
      $or: [{ username }, { email: username.toLowerCase() }],
    });

    if (!user || user.credentials.length === 0) {
      return res.status(404).json({
        success: false,
        error: "No fingerprint registered for this account",
      });
    }

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: user.credentials.map((c) => ({
        id: c.credentialID,
        transports: c.transports as any,
      })),
      userVerification: "preferred",
    });

    challengeStore.set(user.username.toLowerCase(), options.challenge);
    res.json({ success: true, options });
  } catch (error: any) {
    console.error("getAuthenticationOptions error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to get authentication options",
    });
  }
};

export const verifyAuthentication = async (req: any, res: Response) => {
  try {
    const { username, credential: bodyCredential } = req.body;

    if (!username || !bodyCredential) {
      return res
        .status(400)
        .json({ success: false, error: "Username and credential required" });
    }

    const user = await User.findOne({
      $or: [{ username }, { email: username.toLowerCase() }],
    });

    if (!user) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const expectedChallenge = challengeStore.get(user.username.toLowerCase());
    if (!expectedChallenge) {
      return res.status(400).json({
        success: false,
        error: "No authentication challenge. Please retry.",
      });
    }

    const dbCredential = user.credentials.find(
      (c) => c.credentialID === bodyCredential.id,
    );
    if (!dbCredential) {
      return res
        .status(400)
        .json({ success: false, error: "Credential not found" });
    }

    const verification = await verifyAuthenticationResponse({
      response: bodyCredential,
      expectedChallenge,
      // ✅ ARRAY of allowed origins — works online & offline
      expectedOrigin: allowedOrigins,
      expectedRPID: rpID,
      credential: {
        id: dbCredential.credentialID,
        publicKey: Buffer.from(dbCredential.publicKey, "base64url"),
        counter: dbCredential.counter,
        transports: dbCredential.transports as any,
      },
      requireUserVerification: false,
    });

    if (!verification.verified) {
      return res
        .status(401)
        .json({ success: false, error: "Fingerprint verification failed" });
    }

    dbCredential.counter = verification.authenticationInfo.newCounter;
    await user.save();
    challengeStore.delete(user.username.toLowerCase());

    const token = jwt.sign({ userId: user._id }, JWT_SECRET, {
      expiresIn: "7d",
    });

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error("verifyAuthentication error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to verify authentication",
    });
  }
};
