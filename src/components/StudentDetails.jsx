import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabaseClients';
import { useNavigate, useParams } from 'react-router-dom';
import html2pdf from 'html2pdf.js';

export default function StudentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const printableRef = useRef(null);

  const [student, setStudent] = useState(null);
  const [guardians, setGuardians] = useState([]);
  const [emergency, setEmergency] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [editGuardians, setEditGuardians] = useState([]);
  const [editEmergency, setEditEmergency] = useState({});

  useEffect(() => {
    const fetchData = async () => {
      const { data: studentData } = await supabase.from('students').select('*').eq('id', id).single();
      setStudent(studentData);
      setEditData(studentData || {});

      const { data: guardiansData } = await supabase.from('guardians').select('*').eq('student_id', id);
      setGuardians(guardiansData || []);
      setEditGuardians(guardiansData || []);

      const { data: emergencyData } = await supabase.from('emergency_contacts').select('*').eq('student_id', id).single();
      setEmergency(emergencyData);
      setEditEmergency(emergencyData || {});

      const { data: docsData } = await supabase.from('documents').select('*').eq('student_id', id);
      setDocuments(docsData || []);

      setLoading(false);
    };

    fetchData();
  }, [id]);

  if (loading) return <div className="min-h-screen flex items-center justify-center">Chargement de la fiche...</div>;
  if (!student) return <div className="min-h-screen flex items-center justify-center">Élève introuvable.</div>;

  const photo = documents.find(d => d.doc_type === 'photo');
  const acte = documents.find(d => d.doc_type === 'acte_naissance');
  const bulletin = documents.find(d => d.doc_type === 'bulletin');

  const handleExportPDF = () => {
    if (printableRef.current) {
      html2pdf().set({
        margin: 10,
        filename: `Fiche_${student.first_name}_${student.last_name}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true,
          ignoreElements: (element) => element.classList.contains('no-print')
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(printableRef.current).save();
    }
  };

  const handleSave = async () => {
    await supabase.from('students').update({
      first_name: editData.first_name, last_name: editData.last_name, matricule: editData.matricule,
      neighborhood: editData.neighborhood, birth_date: editData.birth_date, birth_place: editData.birth_place,
      gender: editData.gender, nationality: editData.nationality, requested_class: editData.requested_class, subclass: editData.subclass,
    }).eq('id', student.id);

    for (let g of editGuardians) {
      if (g.id) {
        await supabase.from('guardians').update({
          first_name: g.first_name, last_name: g.last_name, whatsapp_number: g.whatsapp_number, profession: g.profession
        }).eq('id', g.id);
      }
    }

    if (editEmergency.id) {
      await supabase.from('emergency_contacts').update({
        full_name: editEmergency.full_name, whatsapp_number: editEmergency.whatsapp_number, relationship: editEmergency.relationship
      }).eq('id', editEmergency.id);
    }

    setStudent(editData);
    setGuardians(editGuardians);
    setEmergency(editEmergency);
    setIsEditing(false);
    alert("✅ Modifications enregistrées avec succès !");
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fileExt = file.name.split('.').pop();
    const fileName = `${student.id}/photo_${Date.now()}.${fileExt}`;
    const { error } = await supabase.storage.from('ecolekonnect-documents').upload(fileName, file);
    
    if (error) {
      alert("Erreur lors de l'upload de la photo.");
      return;
    }

    const { data } = supabase.storage.from('ecolekonnect-documents').getPublicUrl(fileName);
    const newPhotoUrl = data.publicUrl;

    if (photo) {
      await supabase.from('documents').update({ file_url: newPhotoUrl }).eq('id', photo.id);
    } else {
      await supabase.from('documents').insert([{ student_id: student.id, doc_type: 'photo', file_url: newPhotoUrl }]);
    }

    const newPhotoObj = { ...photo, file_url: newPhotoUrl };
    setDocuments([...documents.filter(d => d.doc_type !== 'photo'), newPhotoObj]);
    alert("Photo mise à jour avec succès !");
  };

  const inputClass = "w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none text-sm";

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow-sm no-print">
        <div className="max-w-5xl mx-auto px-4 py-4 flex justify-between items-center">
          <button onClick={() => navigate('/admin')} className="text-blue-600 font-medium flex items-center gap-2 hover:text-blue-800">
            ← Retour à la liste
          </button>
          <div className="flex items-center gap-4">
            {!isEditing ? (
              <button onClick={() => setIsEditing(true)} className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 font-medium text-sm">
                ✏️ Modifier
              </button>
            ) : (
              <button onClick={handleSave} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium text-sm">
                💾 Enregistrer
              </button>
            )}
            <button onClick={handleExportPDF} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm">
              📄 Exporter en PDF
            </button>
          </div>
        </div>
      </header>

      <main ref={printableRef} className="max-w-4xl mx-auto bg-white p-8 m-4 rounded-lg shadow-sm">
        
        <div className="flex justify-between items-center border-b-2 border-gray-800 pb-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">FICHE D'INSCRIPTION</h1>
            <p className="text-gray-500">ÉcoleKonnect - Année Scolaire 2025-2026</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-500">N° Dossier</p>
            <p className="text-lg font-bold text-blue-600">{student.dossier_number}</p>
          </div>
        </div>

        <div className="mb-8">
          <h2 className="text-lg font-bold text-blue-600 mb-3 border-b pb-1">1. Identité de l'élève</h2>
          <div className="flex gap-6">
            <div className="flex flex-col items-center">
              {photo ? (
                <img src={photo.file_url} alt="Photo" className="w-24 h-24 rounded-lg object-cover border" />
              ) : (
                <div className="w-24 h-24 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 border">Pas de photo</div>
              )}
              {isEditing && (
                <label className="mt-2 px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs cursor-pointer hover:bg-gray-200">
                  Changer
                  <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                </label>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 flex-1 text-sm">
              <p><span className="font-semibold text-gray-500">Nom:</span> {isEditing ? <input className={inputClass} value={editData.last_name || ''} onChange={(e) => setEditData({...editData, last_name: e.target.value})} /> : student.last_name}</p>
              <p><span className="font-semibold text-gray-500">Prénoms:</span> {isEditing ? <input className={inputClass} value={editData.first_name || ''} onChange={(e) => setEditData({...editData, first_name: e.target.value})} /> : student.first_name}</p>
              <p><span className="font-semibold text-gray-500">Matricule:</span> {isEditing ? <input className={inputClass} value={editData.matricule || ''} onChange={(e) => setEditData({...editData, matricule: e.target.value})} /> : student.matricule || 'N/A'}</p>
              <p><span className="font-semibold text-gray-500">Classe:</span> {isEditing ? <input className={inputClass} value={editData.requested_class || ''} onChange={(e) => setEditData({...editData, requested_class: e.target.value})} /> : `${student.requested_class || ''} ${student.subclass || ''}`}</p>
              <p><span className="font-semibold text-gray-500">Né(e) le:</span> {isEditing ? <input type="date" className={inputClass} value={editData.birth_date || ''} onChange={(e) => setEditData({...editData, birth_date: e.target.value})} /> : `${student.birth_date ? new Date(student.birth_date).toLocaleDateString('fr-FR') : 'N/A'} à ${student.birth_place}`}</p>
              <p><span className="font-semibold text-gray-500">Genre:</span> {isEditing ? (
                <select className={inputClass} value={editData.gender || ''} onChange={(e) => setEditData({...editData, gender: e.target.value})}>
                  <option value="M">Masculin</option>
                  <option value="F">Féminin</option>
                </select>
              ) : student.gender}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 mb-8">
          <div>
            <h2 className="text-lg font-bold text-blue-600 mb-3 border-b pb-1">2. Parents et Tuteurs</h2>
            <div className="space-y-4 text-sm">
              {guardians.map((g, index) => (
                <div key={g.id || index} className="bg-gray-50 p-3 rounded border border-gray-100">
                  <p className="font-bold uppercase text-gray-600 text-xs">{g.type}</p>
                  {isEditing ? (
                    <div className="space-y-1 mt-1">
                      <input className={inputClass} placeholder="Nom" value={g.last_name || ''} onChange={(e) => { const ng = [...editGuardians]; ng[index].last_name = e.target.value; setEditGuardians(ng); }} />
                      <input className={inputClass} placeholder="WhatsApp" value={g.whatsapp_number || ''} onChange={(e) => { const ng = [...editGuardians]; ng[index].whatsapp_number = e.target.value; setEditGuardians(ng); }} />
                    </div>
                  ) : (
                    <>
                      <p className="font-medium">{g.first_name} {g.last_name}</p>
                      <p>Tel: {g.whatsapp_number || 'N/A'}</p>
                      <p>Prof: {g.profession || 'N/A'}</p>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold text-blue-600 mb-3 border-b pb-1">3. Contact d'urgence</h2>
            {emergency ? (
              <div className="bg-red-50 p-3 rounded border border-red-100 text-sm">
                {isEditing ? (
                  <div className="space-y-1">
                    <input className={inputClass} placeholder="Nom" value={editEmergency.full_name || ''} onChange={(e) => setEditEmergency({...editEmergency, full_name: e.target.value})} />
                    <input className={inputClass} placeholder="Lien" value={editEmergency.relationship || ''} onChange={(e) => setEditEmergency({...editEmergency, relationship: e.target.value})} />
                    <input className={inputClass} placeholder="Téléphone" value={editEmergency.whatsapp_number || ''} onChange={(e) => setEditEmergency({...editEmergency, whatsapp_number: e.target.value})} />
                  </div>
                ) : (
                  <>
                    <p className="font-medium">{emergency.full_name}</p>
                    <p>Lien: {emergency.relationship}</p>
                    <p>Tel: {emergency.whatsapp_number}</p>
                  </>
                )}
              </div>
            ) : <p className="text-gray-400 text-sm">Aucun</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 mb-8">
                    <div>
            <h2 className="text-lg font-bold text-blue-600 mb-3 border-b pb-1">4. Documents</h2>
            <div className="text-sm space-y-2">
              {photo && (
                <a href={photo.file_url} target="_blank" rel="noreferrer" download className="flex items-center gap-2 text-blue-600 hover:text-blue-800 hover:underline">
                  <span>📷</span> <span className="font-medium">Voir / Télécharger la Photo</span>
                </a>
              )}
              {acte && (
                <a href={acte.file_url} target="_blank" rel="noreferrer" download className="flex items-center gap-2 text-purple-600 hover:text-purple-800 hover:underline">
                  <span>📄</span> <span className="font-medium">Voir / Télécharger l'Acte de naissance</span>
                </a>
              )}
              {bulletin && (
                <a href={bulletin.file_url} target="_blank" rel="noreferrer" download className="flex items-center gap-2 text-green-600 hover:text-green-800 hover:underline">
                  <span>📄</span> <span className="font-medium">Voir / Télécharger le Bulletin</span>
                </a>
              )}
              {documents.length === 0 && <p className="text-red-500">Aucun document uploadé</p>}
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold text-blue-600 mb-3 border-b pb-1">5. Gestion Administrative</h2>
            
            {/* Affichage propre du statut (visible dans le PDF) */}
            <p className="text-sm mb-2">
              <span className="font-semibold text-gray-500">Statut des frais:</span> 
              <span className="font-bold text-gray-800 ml-2">{student.payment_status || 'En attente'}</span>
            </p>
            
            {/* Partie interactive (Cachée du PDF) */}
            <div className="no-print">
              <label className="block text-sm font-semibold text-gray-600 mb-1">Modifier le statut :</label>
              <select 
                value={student.payment_status || 'En attente'} 
                onChange={async (e) => {
                  const newStatus = e.target.value;
                  await supabase.from('students').update({ payment_status: newStatus }).eq('id', student.id);
                  setStudent({ ...student, payment_status: newStatus });
                }}
                className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none text-sm mb-4"
              >
                <option value="En attente">En attente de paiement</option>
                <option value="Accompte">Accompte versé</option>
                <option value="Payé">Frais réglés (Validé)</option>
                <option value="Boursier">Boursier (Exonéré)</option>
              </select>

              <button 
                onClick={async () => {
                  if (window.confirm('⚠️ Êtes-vous sûr de vouloir supprimer définitivement cet élève ?')) {
                    await supabase.from('students').delete().eq('id', student.id);
                    navigate('/admin'); 
                  }
                }}
                className="w-full px-4 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 font-medium text-sm border border-red-200"
              >
                🗑️ Supprimer la fiche
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 mt-12 text-sm">
          <div>
            <div className="border-t border-gray-400 mt-8 pt-1">Signature du Directeur</div>
          </div>
          <div>
            <div className="border-t border-gray-400 mt-8 pt-1">Cachet de l'école</div>
          </div>
        </div>

      </main>
    </div>
  );
}