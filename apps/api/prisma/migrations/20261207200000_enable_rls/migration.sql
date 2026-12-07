-- Supabase can expose the public schema through its own REST API. With row level security on and no
-- policies, that API can read and write nothing. Our API connects as the table owner, which is not affected.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Wallet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WalletTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PaymentMethod" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TopUpRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoredFile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShippingCompany" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BuyRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestSeller" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BuyRequestItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestEvent" ENABLE ROW LEVEL SECURITY;
-- Absent from the shadow database used by `prisma migrate dev`.
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
