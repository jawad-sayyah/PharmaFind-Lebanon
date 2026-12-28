import { pool, withTransaction } from './index.ts';
import { adminRepository } from '../models/admins/adminRepository.ts';
import { pharmacyManagerRepository } from '../models/pharmacy_managers/pharmacyManagerRepository.ts';
import { userRepository } from '../models/users/userRepository.ts';
import { hashPassword } from '../utils/crypto.ts';

export async function ensureInitialSeedData(): Promise<void> {
  await ensureDevelopmentCustomer();

  const existing = await pool.query<{ total: number }>(
    'SELECT COUNT(*)::int AS total FROM medicine_categories',
  );
  if ((existing.rows[0]?.total ?? 0) > 0) {
    return;
  }

  console.log('Seeding PharmaFind Lebanon initial catalog and pharmacies...');

  await withTransaction(async (client) => {
    const categoryInputs = [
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
    ];

    const catByName = new Map<string, number>();
    for (const c of categoryInputs) {
      const res = await client.query<{ id: number; name: string }>(
        `INSERT INTO medicine_categories (name, description)
         VALUES ($1, $2)
         RETURNING id, name`,
        [c.name, c.description],
      );
      catByName.set(res.rows[0].name, res.rows[0].id);
    }

    const medicineInputs = [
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
    ];

    const meds: Array<{ id: number }> = [];
    for (const m of medicineInputs) {
      const res = await client.query<{ id: number }>(
        `INSERT INTO medicines (
           category_id, brand_name, generic_name, strength, dosage_form,
           manufacturer, description, document_requirement
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          m.categoryId,
          m.brandName,
          m.genericName,
          m.strength,
          m.dosageForm,
          m.manufacturer,
          m.description,
          m.documentRequirement,
        ],
      );
      meds.push(res.rows[0]);
    }

    const managerInputs = [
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
    ];

    const managers: Array<{ id: number }> = [];
    for (const mgr of managerInputs) {
      const res = await client.query<{ id: number }>(
        `INSERT INTO pharmacy_managers (email, full_name, phone, license_number)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [mgr.email, mgr.fullName, mgr.phone, mgr.licenseNumber],
      );
      managers.push(res.rows[0]);
    }

    const pharmacyInputs = [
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
    ];

    const seededPharmacies: Array<{ id: number; approvalStatus: string }> = [];
    for (const p of pharmacyInputs) {
      const res = await client.query<{ id: number; approval_status: string }>(
        `INSERT INTO pharmacies (
           manager_id, name, license_number, phone, email, governorate, city,
           address, latitude, longitude, approval_status, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id, approval_status`,
        [
          p.managerId,
          p.name,
          p.licenseNumber,
          p.phone,
          p.email,
          p.governorate,
          p.city,
          p.address,
          p.latitude,
          p.longitude,
          p.approvalStatus,
          p.isActive,
        ],
      );
      seededPharmacies.push({
        id: res.rows[0].id,
        approvalStatus: res.rows[0].approval_status,
      });
    }

    // Insert 7-day working hours for all pharmacies
    for (const p of seededPharmacies) {
      for (let day = 0; day < 7; day++) {
        await client.query(
          `INSERT INTO pharmacy_hours (pharmacy_id, day_of_week, open_time, close_time, is_closed)
           VALUES ($1, $2, $3, $4, false)`,
          [p.id, day, day === 0 ? '09:30' : '08:00', day === 0 ? '14:00' : '22:00'],
        );
      }
    }

    // Populate varied realistic inventory and prices across the 4 approved pharmacies
    const basePrices = [11.5, 4.25, 6.8, 9.4, 7.9, 5.5, 13.2, 16.5, 19.0, 5.1, 8.75, 14.0];
    const approvedPharms = seededPharmacies.filter((p) => p.approvalStatus === 'APPROVED');

    for (let pIdx = 0; pIdx < approvedPharms.length; pIdx++) {
      const pharm = approvedPharms[pIdx];
      for (let mIdx = 0; mIdx < meds.length; mIdx++) {
        if ((pIdx + mIdx) % 7 === 0 && mIdx > 3) continue;
        const med = meds[mIdx];
        const qty = 8 + ((pIdx * 7 + mIdx * 3) % 28);
        const priceOffset = (pIdx - 1) * 0.45 + (mIdx % 3) * 0.15;
        const unitPrice = Math.max(2.5, basePrices[mIdx] + priceOffset).toFixed(2);

        const invRes = await client.query<{ id: number }>(
          `INSERT INTO pharmacy_inventory (
             pharmacy_id, medicine_id, quantity, reserved_quantity, unit_price, is_available
           )
           VALUES ($1, $2, $3, 0, $4, true)
           RETURNING id`,
          [pharm.id, med.id, qty, unitPrice],
        );

        await client.query(
          `INSERT INTO inventory_logs (
             inventory_id, pharmacy_id, medicine_id, action_type,
             quantity_change, reserved_change, quantity_before, quantity_after,
             reserved_before, reserved_after, actor_role, notes
           )
           VALUES ($1, $2, $3, 'STOCK_IN', $4, 0, 0, $4, 0, 0, 'SYSTEM', 'Initial catalog stock')`,
          [invRes.rows[0].id, pharm.id, med.id, qty],
        );
      }
    }
  });

  console.log('PharmaFind Lebanon seed complete.');
}

async function ensureDevelopmentCustomer(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    return;
  }

  const email = process.env['DEV_CUSTOMER_EMAIL']?.trim().toLowerCase();
  const password = process.env['DEV_CUSTOMER_PASSWORD'];

  if (!email && !password) {
    return;
  }
  if (!email || !password) {
    throw new Error('Set both DEV_CUSTOMER_EMAIL and DEV_CUSTOMER_PASSWORD to seed a development customer.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('DEV_CUSTOMER_EMAIL must be a valid email address.');
  }
  if (password.length < 8) {
    throw new Error('DEV_CUSTOMER_PASSWORD must be at least 8 characters.');
  }

  const [existingCustomer, existingManager, existingAdmin] = await Promise.all([
    userRepository.findByEmail(email),
    pharmacyManagerRepository.findByEmail(email),
    adminRepository.findByEmail(email),
  ]);
  if (existingCustomer) {
    return;
  }
  if (existingManager || existingAdmin) {
    throw new Error('DEV_CUSTOMER_EMAIL is already used by a non-customer account.');
  }

  await userRepository.create({
    email,
    passwordHash: hashPassword(password),
    fullName: process.env['DEV_CUSTOMER_FULL_NAME']?.trim() || 'Development Customer',
  });
  console.log('Development customer account created.');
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
