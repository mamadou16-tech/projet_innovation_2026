/* Identité visuelle et médias du site.
   Pour afficher de VRAIES photos ou une vidéo de train :
   1. déposez les fichiers dans le dossier  frontend/img/hero/  (photos horizontales, environ 1920 x 800 px, moins de 400 Ko chacune ; vidéo mp4 de moins de 10 Mo)
   2. adaptez les noms ci-dessous. Les fichiers absents sont ignorés : le site affiche alors le dessin de train par défaut.
   Utilisez uniquement des images dont vous avez le droit (médiathèque ONCF / IFF, ou images sous licence libre avec mention dans « credits »). */
window.PF = window.PF || {};
PF.BRAND = {
  nom: 'ONCF | IFF',
  sousTitre: 'Plateforme de pilotage du plan de formation',
  logos: [] // exemple : ['img/logo-oncf.png', 'img/logo-iff.png']
};
PF.MEDIAS = {
  video: '', // exemple : 'img/hero/train.mp4' (remplace les photos)
  photos: ['img/hero/photo-1.jpg', 'img/hero/photo-2.jpg', 'img/hero/photo-3.jpg', 'img/hero/photo-4.jpg'],
  intervalle: 7000, // durée d'affichage de chaque photo, en millisecondes
  credits: '' // exemple : 'Wikimedia Commons (CC BY-SA), ONCF' : s'affiche en pied de page
};