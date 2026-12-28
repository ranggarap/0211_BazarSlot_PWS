module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define('User', {
    id_user: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nama: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'TENANT',
      validate: { isIn: [['ADMIN', 'TENANT']] },
    },
    no_hp: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    nama_usaha: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    status_aktif: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      defaultValue: 1,
      validate: { isIn: [[0, 1]] },
    },
  }, {
    tableName: 'users',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  User.associate = (models) => {
    User.hasMany(models.RefreshToken, { foreignKey: 'id_user', as: 'sesi' });
    User.hasMany(models.Pendaftaran, { foreignKey: 'id_user', as: 'pendaftaran' });
    User.hasMany(models.Pembayaran, { foreignKey: 'verified_by', as: 'verifikasi_pembayaran' });
    User.hasMany(models.Qris, { foreignKey: 'updated_by', as: 'qris' });
  };

  return User;
};
