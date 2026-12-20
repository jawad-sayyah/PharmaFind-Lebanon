import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  inventoryLogs,
  medicineCategories,
  medicines,
  pharmacies,
  pharmacyHours,
  pharmacyInventory,
  pharmacyManagers,
} from './schema.ts';

export async function ensureInitialSeedData(): Promise<void> {
  const existingCats = await db.select({ total: count() }).from(medicineCategories);
  if ((existingCats[0]?.total ?? 0) > 0) {
    return;
  }

  console.log('Seeding PharmaFind Lebanon initial catalog and pharmacies...');

  await db.transaction(async (tx) => {
    const categories = await tx
      .insert(medicineCategories)
      .values([
        {
          name: 'Antibiotics & Anti-Infectives',
          description: 'Prescription antibacterial and antimicrobial treatments.',
        },
        {
          name: 'Cardiovascular & Blood Pressure',
          description: 'Beta-blockers, ACE inhibitors, statins, and antiplatelet therapy.',
        },
        {
          name: 'Diabetes & Endocrine',
          description: 'Oral hypoglycemics, insulin therapies, and thyroid regulation.',
        },
        {
          name: 'Respiratory & Allergy',
          description: 'Bronchodilators, inhalers, and non-drowsy antihistamines.',
        },
        {
          name: 'Pain, Fever & Inflammation',
          description: 'OTC analgesics, antipyretics, and topical anti-inflammatories.',
        },
        {
          name: 'Gastrointestinal',
          description: 'Proton pump inhibitors and digestive care.',
        },
      ])
      .returning();

    const catByName = new Map(categories.map((c) => [c.name, c.id]));

    const meds = await tx
      .insert(medicines)
      .values([
        {
          categoryId: catByName.get('Antibiotics & Anti-Infectives')!,
          brandName: 'Augmentin',
          genericName: 'Amoxicillin / Clavulanic Acid',
          strength: '1000 mg',
          dosageForm: 'Film-coated Tablet (14s)',
          manufacturer: 'GSK',
          description: 'Broad-spectrum penicillin antibiotic. Requires a valid physician prescription.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Pain, Fever & Inflammation')!,
          brandName: 'Panadol Extra',
          genericName: 'Paracetamol / Caffeine',
          strength: '500 mg / 65 mg',
          dosageForm: 'Tablet (24s)',
          manufacturer: 'Haleon',
          description: 'Fast-acting analgesic and antipyretic for headaches and mild-to-moderate pain.',
          documentRequirement: 'NONE',
        },
        {
          categoryId: catByName.get('Diabetes & Endocrine')!,
          brandName: 'Glucophage',
          genericName: 'Metformin HCl',
          strength: '850 mg',
          dosageForm: 'Tablet (30s)',
          manufacturer: 'Merck',
          description: 'First-line oral antihyperglycemic medication for type 2 diabetes management.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Cardiovascular & Blood Pressure')!,
          brandName: 'Concor',
          genericName: 'Bisoprolol Fumarate',
          strength: '5 mg',
          dosageForm: 'Tablet (30s)',
          manufacturer: 'Merck',
          description: 'Cardioselective beta-blocker for hypertension and chronic heart conditions.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Respiratory & Allergy')!,
          brandName: 'Ventolin Evohaler',
          genericName: 'Salbutamol Sulfate',
          strength: '100 mcg/dose',
          dosageForm: 'Pressurized Inhaler (200 doses)',
          manufacturer: 'GSK',
          description: 'Short-acting beta-2 agonist bronchodilator inhaler.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Respiratory & Allergy')!,
          brandName: 'Zyrtec',
          genericName: 'Cetirizine Dihydrochloride',
          strength: '10 mg',
          dosageForm: 'Tablet (20s)',
          manufacturer: 'UCB',
          description: 'Once-daily antihistamine for seasonal allergic rhinitis and urticaria.',
          documentRequirement: 'NONE',
        },
        {
          categoryId: catByName.get('Gastrointestinal')!,
          brandName: 'Nexium',
          genericName: 'Esomeprazole',
          strength: '40 mg',
          dosageForm: 'Gastro-resistant Tablet (14s)',
          manufacturer: 'AstraZeneca',
          description: 'Proton pump inhibitor for gastroesophageal reflux and gastric protection.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Cardiovascular & Blood Pressure')!,
          brandName: 'Lipitor',
          genericName: 'Atorvastatin Calcium',
          strength: '20 mg',
          dosageForm: 'Tablet (30s)',
          manufacturer: 'Pfizer',
          description: 'HMG-CoA reductase inhibitor for lipid management.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Cardiovascular & Blood Pressure')!,
          brandName: 'Plavix',
          genericName: 'Clopidogrel Bisulfate',
          strength: '75 mg',
          dosageForm: 'Tablet (28s)',
          manufacturer: 'Sanofi',
          description: 'Antiplatelet agent prescribed for cardiovascular event prevention.',
          documentRequirement: 'PRESCRIPTION',
        },
        {
          categoryId: catByName.get('Pain, Fever & Inflammation')!,
          brandName: 'Advil Liqui-Gels',
          genericName: 'Ibuprofen',
          strength: '400 mg',
          dosageForm: 'Soft Capsule (20s)',
          manufacturer: 'Haleon',
          description: 'Non-steroidal anti-inflammatory relief for muscular pain and fever.',
          documentRequirement: 'NONE',
        },
        {
          categoryId: catByName.get('Pain, Fever & Inflammation')!,
          brandName: 'Voltaren Emulgel',
          genericName: 'Diclofenac Diethylamine',
          strength: '1.16%',
          dosageForm: 'Topical Gel (50g)',
          manufacturer: 'GSK',
          description: 'Targeted topical anti-inflammatory gel for joint and muscle strain.',
          documentRequirement: 'NONE',
        },
        {
          categoryId: catByName.get('Cardiovascular & Blood Pressure')!,
          brandName: 'Rivotril (Controlled)',
          genericName: 'Clonazepam',
          strength: '2 mg',
          dosageForm: 'Scored Tablet (30s)',
          manufacturer: 'Roche',
          description: 'Controlled neurological therapy requiring official Ministry-stamped authorization.',
          documentRequirement: 'CONTROLLED_AUTH',
        },
      ])
      .returning();

    const managers = await tx
      .insert(pharmacyManagers)
      .values([
        {
          email: 'hamra.care@pharmafind.lb',
          fullName: 'Dr. Rami Haddad',
          phone: '+961 1 345 210',
          licenseNumber: 'OPL-BEI-1142',
        },
        {
          email: 'achrafieh.central@pharmafind.lb',
          fullName: 'Dr. Nadine Karam',
          phone: '+961 1 209 440',
          licenseNumber: 'OPL-BEI-2089',
        },
        {
          email: 'jounieh.bay@pharmafind.lb',
          fullName: 'Dr. Tarek Mansour',
          phone: '+961 9 914 820',
          licenseNumber: 'OPL-KES-3310',
        },
      ])
      .returning();

    const seededPharmacies = await tx
      .insert(pharmacies)
      .values([
        {
          managerId: managers[0].id,
          name: 'Pharmacie Al-Hamra',
          licenseNumber: 'PH-LB-1001',
          phone: '+961 1 345 210',
          email: 'hamra.care@pharmafind.lb',
          governorate: 'Beirut',
          city: 'Beirut — Hamra',
          address: 'Bliss Street, Facing AUB Medical Gate, Hamra',
          latitude: 33.8995,
          longitude: 35.4812,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          managerId: managers[1].id,
          name: 'Pharmacie Sassine Centrale',
          licenseNumber: 'PH-LB-1002',
          phone: '+961 1 209 440',
          email: 'achrafieh.central@pharmafind.lb',
          governorate: 'Beirut',
          city: 'Beirut — Achrafieh',
          address: 'Sassine Square, Building 14, Achrafieh',
          latitude: 33.8878,
          longitude: 35.5184,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          managerId: managers[2].id,
          name: 'Jounieh Bay Pharmacy',
          licenseNumber: 'PH-LB-1003',
          phone: '+961 9 914 820',
          email: 'jounieh.bay@pharmafind.lb',
          governorate: 'Mount Lebanon',
          city: 'Jounieh',
          address: 'Fouad Chehab Boulevard, Maameltein',
          latitude: 33.9808,
          longitude: 35.6178,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          managerId: managers[0].id,
          name: 'Al-Mina Medical Pharmacy',
          licenseNumber: 'PH-LB-1004',
          phone: '+961 6 602 315',
          email: 'mina.medical@pharmafind.lb',
          governorate: 'North Lebanon',
          city: 'Tripoli',
          address: 'Corniche Al-Mina, Near Port Square',
          latitude: 34.4494,
          longitude: 35.8152,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          managerId: managers[2].id,
          name: 'Bekaa Valley Pharmacy',
          licenseNumber: 'PH-LB-1005',
          phone: '+961 8 812 900',
          email: 'bekaa.valley@pharmafind.lb',
          governorate: 'Bekaa',
          city: 'Zahle',
          address: 'Boulevard Zahle, Ground Floor Center',
          latitude: 33.8467,
          longitude: 35.902,
          approvalStatus: 'PENDING',
          isActive: true,
        },
      ])
      .returning();

    // Insert 7-day working hours for all pharmacies
    for (const p of seededPharmacies) {
      await tx.insert(pharmacyHours).values(
        Array.from({ length: 7 }, (_, day) => ({
          pharmacyId: p.id,
          dayOfWeek: day,
          openTime: day === 0 ? '09:30' : '08:00',
          closeTime: day === 0 ? '14:00' : '22:00',
          isClosed: false,
        })),
      );
    }

    // Populate varied realistic inventory and prices across the 4 approved pharmacies
    const basePrices = [11.5, 4.25, 6.8, 9.4, 7.9, 5.5, 13.2, 16.5, 19.0, 5.1, 8.75, 14.0];
    const approvedPharms = seededPharmacies.filter((p) => p.approvalStatus === 'APPROVED');

    for (let pIdx = 0; pIdx < approvedPharms.length; pIdx++) {
      const pharm = approvedPharms[pIdx];
      for (let mIdx = 0; mIdx < meds.length; mIdx++) {
        // Leave a couple items out of specific pharmacies to make comparison realistic
        if ((pIdx + mIdx) % 7 === 0 && mIdx > 3) continue;
        const med = meds[mIdx];
        const qty = 8 + ((pIdx * 7 + mIdx * 3) % 28);
        const priceOffset = ((pIdx - 1) * 0.45) + ((mIdx % 3) * 0.15);
        const unitPrice = Math.max(2.5, basePrices[mIdx] + priceOffset).toFixed(2);

        const invInserted = await tx
          .insert(pharmacyInventory)
          .values({
            pharmacyId: pharm.id,
            medicineId: med.id,
            quantity: qty,
            reservedQuantity: 0,
            unitPrice,
            isAvailable: true,
          })
          .returning();

        await tx.insert(inventoryLogs).values({
          inventoryId: invInserted[0].id,
          pharmacyId: pharm.id,
          medicineId: med.id,
          actionType: 'STOCK_IN',
          quantityChange: qty,
          reservedChange: 0,
          quantityBefore: 0,
          quantityAfter: qty,
          reservedBefore: 0,
          reservedAfter: 0,
          actorRole: 'SYSTEM',
          notes: 'Initial catalog stock',
        });
      }
    }
  });

  console.log('PharmaFind Lebanon seed complete.');
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('seed.ts');

if (isDirectRun) {
  import('./index.ts')
    .then(async ({ closePool }) => {
      try {
        await ensureInitialSeedData();
      } finally {
        await closePool();
      }
    })
    .catch((err) => {
      console.error('Seed script failed:', err);
      process.exit(1);
    });
}

