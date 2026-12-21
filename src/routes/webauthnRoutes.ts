import { Router } from "express";
import {
  getRegistrationOptions,
  verifyRegistration,
  getAuthenticationOptions,
  verifyAuthentication,
} from "../controllers/webauthnController";
import { authenticate } from "../middleware/auth";

const router = Router();

// Public — login with fingerprint
router.post("/authenticate/options", getAuthenticationOptions);
router.post("/authenticate/verify", verifyAuthentication);

// Protected — enroll fingerprint
router.post("/register/options", authenticate, getRegistrationOptions);
router.post("/register/verify", authenticate, verifyRegistration);

export default router;
