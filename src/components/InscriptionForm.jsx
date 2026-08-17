import { useState } from 'react';
import { supabase } from '../lib/supabaseClients';

export default function InscriptionForm() {
  const [step, setStep] = useState(1);
  const [isSuccess, setIsSuccess] = useState(false);
  const [numDossier, setNumDossier] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [files, setFiles] = useState({ photo: null, acte: null, bulletin: null });
  
  const [formData, setFormData] = useState({
    matricule: '', prenoms: '', nom: '', dateNaissance: '', lieuNaissance: '',
    genre: '', nationalite: '', quartier: '', classeDemandee: '', fraisScolarite: '', sousClasse: '',
    pereNom: '', perePrenom: '', pereWhatsapp: '', pereProfession: '',
    mereNom: '', merePrenom: '', mereWhatsapp: '', mereProfession: '',
    tuteurNom: '', tuteurPrenom: '', tuteurWhatsapp: '', tuteurProfession: '',
    urgenceNom: '', urgenceWhatsapp: '', urgenceRelation: '',
  });

  const tarifs = { '6ème': '150 000 FCFA', '5ème': '150 000 FCFA', 'CM2': '120 000 FCFA', 'CM1': '120 000 FCFA' };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    if (name === 'classeDemandee') {
      setFormData(prev => ({ ...prev, classeDemandee: value, fraisScolarite: tarifs[value] || 'Non défini' }));
    }
  };

  const handleFileChange = (e) => {
    const { name, files: fileList } = e.target;
    if (fileList.length > 0) {
      setFiles(prev => ({ ...prev, [name]: fileList[0] }));
    }
  };

  const nextStep = () => setStep(step + 1);
  const prevStep = () => setStep(step - 1);

  const uploadFile = async (file, studentId, docType) => {
    if (!file) return null;
    
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${studentId}/${docType}_${Date.now()}.${fileExt}`;
      
      // Utilise le bon nom de bucket (en minuscules avec tirets)
      const { error } = await supabase.storage
        .from('ecolekonnect-documents')
        .upload(fileName, file);
      
      if (error) {
        console.error("Erreur upload:", error);
        return null;
      }
      
      const { data } = supabase.storage
        .from('ecolekonnect-documents')
        .getPublicUrl(fileName);
      
      return data.publicUrl;
    } catch (error) {
      console.error("Erreur lors du téléchargement:", error);
      return null;
    }
  };

    const handleSubmit = async (e) => {
    e.preventDefault();

    // Si on n'est pas à la dernière étape, on vérifie les champs avant de passer à la suivante
    if (step < 4) {
      // Vérification de l'Étape 1
      if (step === 1) {
        if (!formData.prenoms || !formData.nom || !formData.dateNaissance || !formData.lieuNaissance || !formData.genre || !formData.nationalite || !formData.quartier || !formData.classeDemandee) {
          alert("⚠️ Veuillez remplir tous les champs obligatoires de l'élève avant de continuer.");
          return; // Bloque le passage
        }
      }
      
      // Vérification de l'Étape 2 (Père et Mère obligatoires, Tuteur facultatif)
      if (step === 2) {
        if (!formData.pereNom || !formData.pereWhatsapp || !formData.mereNom || !formData.mereWhatsapp) {
          alert("⚠️ Veuillez remplir les informations du Père et de la Mère avant de continuer.");
          return;
        }
      }

      // Vérification de l'Étape 3
      if (step === 3) {
        if (!formData.urgenceNom || !formData.urgenceWhatsapp || !formData.urgenceRelation) {
          alert("⚠️ Veuillez remplir le contact d'urgence avant de continuer.");
          return;
        }
      }

      // Si tout est bon, on passe à l'étape suivante
      setStep(step + 1);
      return; // On arrête la fonction ici, on n'envoie rien à Supabase
    }

    // --- Si on est à l'Étape 4, on envoie les données à Supabase ---
    setIsLoading(true);

    try {
      // 1. Récupérer la configuration de la classe choisie
      const { data: classConfig } = await supabase
        .from('classes')
        .select('max_per_subclass, num_subclasses')
        .eq('name', formData.classeDemandee)
        .maybeSingle();

      const maxPerGroup = classConfig?.max_per_subclass || 30;
      const numSubs = classConfig?.num_subclasses || 2;

      // 2. Compter les élèves existants
      const { data: existingStudents } = await supabase
        .from('students')
        .select('subclass')
        .eq('requested_class', formData.classeDemandee);

      // 3. Logique d'attribution de la sous-classe
      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
      let assignedSubclass = 'A';

      if (existingStudents) {
        for (let i = 0; i < numSubs; i++) {
          const letter = letters[i];
          const countInThisSub = existingStudents.filter(s => s.subclass === letter).length;
          if (countInThisSub < maxPerGroup) {
            assignedSubclass = letter;
            break;
          }
        }
      }

      // 4. Insérer l'élève
      const { data: studentData, error: studentError } = await supabase
        .from('students')
        .insert([{
          matricule: formData.matricule || null,
          first_name: formData.prenoms,
          last_name: formData.nom,
          birth_date: formData.dateNaissance || null,
          birth_place: formData.lieuNaissance,
          gender: formData.genre,
          nationality: formData.nationalite,
          neighborhood: formData.quartier,
          requested_class: formData.classeDemandee,
          subclass: assignedSubclass,
          payment_status: 'En attente',
        }])
        .select();

      if (studentError) throw studentError;

      const studentId = studentData[0].id;
      const generatedDossier = studentData[0].dossier_number;

      // 5. Insertion des Parents
      const guardiansToInsert = [];
      if (formData.pereNom) guardiansToInsert.push({ student_id: studentId, type: 'pere', first_name: formData.perePrenom, last_name: formData.pereNom, whatsapp_number: formData.pereWhatsapp, profession: formData.pereProfession });
      if (formData.mereNom) guardiansToInsert.push({ student_id: studentId, type: 'mere', first_name: formData.merePrenom, last_name: formData.mereNom, whatsapp_number: formData.mereWhatsapp, profession: formData.mereProfession });
      if (formData.tuteurNom) guardiansToInsert.push({ student_id: studentId, type: 'tuteur', first_name: formData.tuteurPrenom, last_name: formData.tuteurNom, whatsapp_number: formData.tuteurWhatsapp, profession: formData.tuteurProfession });

      if (guardiansToInsert.length > 0) {
        const { error: guardiansError } = await supabase.from('guardians').insert(guardiansToInsert);
        if (guardiansError) throw guardiansError;
      }

      // 6. Urgence
      const { error: emergencyError } = await supabase
        .from('emergency_contacts')
        .insert([{ student_id: studentId, full_name: formData.urgenceNom, whatsapp_number: formData.urgenceWhatsapp, relationship: formData.urgenceRelation }]);
      if (emergencyError) throw emergencyError;

      // 7. Documents
      const documentsToInsert = [];
      const photoUrl = await uploadFile(files.photo, studentId, 'photo');
      if (photoUrl) documentsToInsert.push({ student_id: studentId, doc_type: 'photo', file_url: photoUrl });
      const acteUrl = await uploadFile(files.acte, studentId, 'acte_naissance');
      if (acteUrl) documentsToInsert.push({ student_id: studentId, doc_type: 'acte_naissance', file_url: acteUrl });
      const bulletinUrl = await uploadFile(files.bulletin, studentId, 'bulletin');
      if (bulletinUrl) documentsToInsert.push({ student_id: studentId, doc_type: 'bulletin', file_url: bulletinUrl });

      if (documentsToInsert.length > 0) {
        const { error: docsError } = await supabase.from('documents').insert(documentsToInsert);
        if (docsError) throw docsError;
      }

      setNumDossier(generatedDossier);
      setIsSuccess(true);

    } catch (error) {
      console.error("Erreur lors de la soumission:", error);
      alert("Une erreur est survenue lors de l'envoi du formulaire. Vérifiez votre connexion et réessayez.");
    } finally {
      setIsLoading(false);
    }
  };

  const ouvrirWhatsApp = () => {
    const message = `*NOUVELLE INSCRIPTION ECOLEKONNECT*%0A
*Numéro de dossier:* ${numDossier}%0A%0A
*INFORMATIONS ÉLÈVE*%0A
- Nom et Prénoms: ${formData.nom} ${formData.prenoms}%0A
- Classe demandée: ${formData.classeDemandee}%0A%0A
*PARENTS*%0A
- Père: ${formData.pereNom} (WhatsApp: ${formData.pereWhatsapp})%0A
- Mère: ${formData.mereNom} (WhatsApp: ${formData.mereWhatsapp})`;
    window.open(`https://wa.me/?text=${message}`, '_blank');
  };

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
            <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Succès !</h2>
          <p className="text-gray-600 mb-6">Votre demande d'inscription a bien été reçue.<br/>Notre équipe vous contactera dans les 48 heures ouvrables.</p>
          
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-6">
            <p className="text-sm text-gray-500 font-medium">Votre numéro de dossier</p>
            <p className="text-2xl font-bold text-blue-600 tracking-wider mt-1">{numDossier}</p>
          </div>

          <button 
            onClick={ouvrirWhatsApp}
            className="w-full bg-green-500 text-white font-bold py-3 rounded-xl hover:bg-green-600 transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg>
            Partager sur WhatsApp
          </button>
        </div>
      </div>
    );
  }

  const progress = (step / 4) * 100;

  // Styles réutilisables pour les inputs
  const inputClass = "mt-1 block w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-gray-700";
  const labelClass = "block text-sm font-semibold text-gray-600";

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-lg p-6 md:p-10">
        
        {/* En-tête */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center text-white text-2xl font-bold mb-3 shadow-lg">
            EK
          </div>
          <h2 className="text-2xl font-bold text-gray-800">Inscription de l'élève</h2>
          <p className="text-gray-500 text-sm mt-1">ÉcoleKonnect - Plateforme officielle</p>
        </div>

        {/* Barre de progression */}
        <div className="mb-8">
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" style={{ width: `${progress}%` }}></div>
          </div>
          <div className="flex justify-between mt-2">
            <span className={`text-xs ${step >= 1 ? 'text-blue-600 font-bold' : 'text-gray-400'}`}>1. Élève</span>
            <span className={`text-xs ${step >= 2 ? 'text-blue-600 font-bold' : 'text-gray-400'}`}>2. Parents</span>
            <span className={`text-xs ${step >= 3 ? 'text-blue-600 font-bold' : 'text-gray-400'}`}>3. Urgence</span>
            <span className={`text-xs ${step >= 4 ? 'text-blue-600 font-bold' : 'text-gray-400'}`}>4. Documents</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* ============== ÉTAPE 1 ============== */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className={labelClass}>Matricule </label>
                <input type="text" name="matricule" value={formData.matricule} onChange={handleChange} placeholder="Laissez vide si inconnu" className={inputClass} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Prénoms *</label>
                  <input type="text" name="prenoms" required value={formData.prenoms} onChange={handleChange} className={inputClass} placeholder="Ex: Jean Marie" />
                </div>
                <div>
                  <label className={labelClass}>Nom *</label>
                  <input type="text" name="nom" required value={formData.nom} onChange={handleChange} className={inputClass} placeholder="Ex: Kouassi" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Date de naissance *</label>
                  <input type="date" name="dateNaissance" required value={formData.dateNaissance} onChange={handleChange} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Lieu de naissance *</label>
                  <input type="text" name="lieuNaissance" required value={formData.lieuNaissance} onChange={handleChange} className={inputClass} placeholder="Ex: Abidjan" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Genre *</label>
                  <select name="genre" required value={formData.genre} onChange={handleChange} className={inputClass}>
                    <option value="">Sélectionner...</option>
                    <option value="M">Masculin</option>
                    <option value="F">Féminin</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Nationalité *</label>
                  <input type="text" name="nationalite" required value={formData.nationalite} onChange={handleChange} className={inputClass} placeholder="Ex: Ivoirienne" />
                </div>
              </div>

              <div>
                <label className={labelClass}>Quartier de résidence *</label>
                <input type="text" name="quartier" required value={formData.quartier} onChange={handleChange} className={inputClass} placeholder="Ex: Cocody Riviera 2" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Classe demandée *</label>
                  <select name="classeDemandee" required value={formData.classeDemandee} onChange={handleChange} className={inputClass}>
                    <option value="">Sélectionner...</option>
                    <option value="CM1">CM1</option>
                    <option value="CM2">CM2</option>
                    <option value="6ème">6ème</option>
                    <option value="5ème">5ème</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Frais de scolarité</label>
                  <input type="text" name="fraisScolarite" value={formData.fraisScolarite} readOnly className={`${inputClass} bg-gray-100 font-semibold`} placeholder="Automatique" />
                </div>
              </div>
            </div>
          )}

          {/* ============== ÉTAPE 2 ============== */}
          {step === 2 && (
            <div className="space-y-5">
              
              {/* Carte Père */}
              <div className="border border-gray-200 p-5 rounded-xl bg-white shadow-sm">
                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <span className="bg-blue-100 text-blue-600 px-2 py-1 rounded text-sm">Père</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input type="text" name="pereNom" value={formData.pereNom} onChange={handleChange} placeholder="Nom" className={inputClass} />
                  <input type="text" name="perePrenom" value={formData.perePrenom} onChange={handleChange} placeholder="Prénom" className={inputClass} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                  <input type="tel" name="pereWhatsapp" value={formData.pereWhatsapp} onChange={handleChange} placeholder="Numéro WhatsApp" className={inputClass} />
                  <input type="text" name="pereProfession" value={formData.pereProfession} onChange={handleChange} placeholder="Profession" className={inputClass} />
                </div>
              </div>

              {/* Carte Mère */}
              <div className="border border-gray-200 p-5 rounded-xl bg-white shadow-sm">
                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <span className="bg-pink-100 text-pink-600 px-2 py-1 rounded text-sm">Mère</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input type="text" name="mereNom" value={formData.mereNom} onChange={handleChange} placeholder="Nom" className={inputClass} />
                  <input type="text" name="merePrenom" value={formData.merePrenom} onChange={handleChange} placeholder="Prénom" className={inputClass} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                  <input type="tel" name="mereWhatsapp" value={formData.mereWhatsapp} onChange={handleChange} placeholder="Numéro WhatsApp" className={inputClass} />
                  <input type="text" name="mereProfession" value={formData.mereProfession} onChange={handleChange} placeholder="Profession" className={inputClass} />
                </div>
              </div>

              {/* Carte Tuteur */}
              <div className="border border-gray-200 p-5 rounded-xl bg-white shadow-sm">
                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <span className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-sm">Tuteur (si applicable)</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input type="text" name="tuteurNom" value={formData.tuteurNom} onChange={handleChange} placeholder="Nom" className={inputClass} />
                  <input type="text" name="tuteurPrenom" value={formData.tuteurPrenom} onChange={handleChange} placeholder="Prénom" className={inputClass} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                  <input type="tel" name="tuteurWhatsapp" value={formData.tuteurWhatsapp} onChange={handleChange} placeholder="Numéro WhatsApp" className={inputClass} />
                  <input type="text" name="tuteurProfession" value={formData.tuteurProfession} onChange={handleChange} placeholder="Profession" className={inputClass} />
                </div>
              </div>
            </div>
          )}

          {/* ============== ÉTAPE 3 ============== */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="bg-red-50 p-4 rounded-xl text-red-600 text-sm font-medium mb-4">
                🚨 En cas de problème grave, qui appeler ?
              </div>
              <div>
                <label className={labelClass}>Nom et Prénom du contact *</label>
                <input type="text" name="urgenceNom" required value={formData.urgenceNom} onChange={handleChange} className={inputClass} placeholder="Ex: Konan Yao" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Numéro WhatsApp *</label>
                  <input type="tel" name="urgenceWhatsapp" required value={formData.urgenceWhatsapp} onChange={handleChange} className={inputClass} placeholder="Ex: +225 07 00 00 00 00" />
                </div>
                <div>
                  <label className={labelClass}>Lien de parenté *</label>
                  <input type="text" name="urgenceRelation" placeholder="Ex: Oncle, Tante..." required value={formData.urgenceRelation} onChange={handleChange} className={inputClass} />
                </div>
              </div>
            </div>
          )}

          {/* ============== ÉTAPE 4 ============== */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <label className={labelClass}>Photo de l'élève</label>
                <input type="file" name="photo" accept="image/*" onChange={handleFileChange} className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-3 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
              </div>
              <div>
                <label className={labelClass}>Acte de naissance (PDF)</label>
                <input type="file" name="acte" accept=".pdf" onChange={handleFileChange} className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-3 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
              </div>
              <div>
                <label className={labelClass}>Bulletin de l'année précédente (PDF)</label>
                <input type="file" name="bulletin" accept=".pdf" onChange={handleFileChange} className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-3 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
              </div>
              <div className="bg-blue-50 p-4 rounded-xl text-blue-700 text-sm">
                ✅ Vérifiez bien vos informations avant de soumettre. Un numéro de dossier vous sera attribué à la fin.
              </div>
            </div>
          )}

          {/* Boutons de navigation */}
          <div className="flex justify-between mt-8">
            {step > 1 ? (
              <button type="button" onClick={prevStep} className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition font-medium">
                ← Précédent
              </button>
            ) : <div></div>}

                        {step < 4 ? (
              <button type="submit" className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-bold shadow-md">
                Suivant →
              </button>
            ) : (
              // Le bouton de soumission final reste pareil
              <button type="submit" disabled={isLoading} className={`px-8 py-3 text-white rounded-lg transition flex items-center gap-2 font-bold shadow-md ${isLoading ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}>
                {isLoading ? 'Envoi en cours...' : '🎉 Soumettre l\'inscription'}
              </button>
            
            )}
          </div>
        </form>
      </div>
    </div>
  );
}